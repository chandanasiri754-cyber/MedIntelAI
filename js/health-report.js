document.addEventListener("DOMContentLoaded", () => {

    const historyKey = "medintel_prediction_history_v1";

    // Deployed Flask backend URL
    const API_BASE_URL = "https://medintelai-bz8y.onrender.com";

    const button = document.getElementById("generateReportButton");
    const status = document.getElementById("reportStatus");

    if (!button || !status) {
        console.error("Health report elements not found.");
        return;
    }

    // Read prediction history from browser storage
    function getHistory() {
        try {
            const history = JSON.parse(
                localStorage.getItem(historyKey) || "[]"
            );

            return Array.isArray(history) ? history : [];

        } catch (error) {
            console.error("Could not read prediction history:", error);
            return [];
        }
    }

    // Get latest prediction record
    function getLatestRecord() {
        const history = getHistory();
        return history.length ? history[0] : null;
    }

    function getPredictions(record) {
        return record && Array.isArray(record.predictions)
            ? record.predictions
            : [];
    }

    // Display latest prediction information
    function displayHistory() {

        const record = getLatestRecord();
        const predictions = getPredictions(record);
        const top = predictions[0];

        document.getElementById("latestPrediction").textContent =
            top ? (top.disease || "Unknown condition") :
            "No prediction available";

        const score = top?.probability;

        document.getElementById("latestProbability").textContent =
            typeof score === "number" && Number.isFinite(score)
                ? `${score.toFixed(2)}% (model estimate)`
                : "--";

        document.getElementById("reportSymptoms").textContent =
            record && Array.isArray(record.symptoms) &&
            record.symptoms.length
                ? record.symptoms.join(", ")
                : "--";
    }

    displayHistory();

    // Generate and download PDF
    button.addEventListener("click", async () => {

        const name =
            document.getElementById("patientName").value.trim();

        const ageValue =
            document.getElementById("patientAge").value;

        const gender =
            document.getElementById("patientGender").value;

        const bmiValue =
            document.getElementById("reportBMI").value;

        const bmiCategory =
            document.getElementById("reportBMICategory").value.trim();

        const waterIntake =
            document.getElementById("reportWater").value.trim();

        // Validate patient name
        if (!name) {
            status.textContent = "Please enter the patient's name.";
            return;
        }

        // Validate age
        if (ageValue && (
            !Number.isInteger(Number(ageValue)) ||
            Number(ageValue) < 1 ||
            Number(ageValue) > 120
        )) {
            status.textContent =
                "Please enter a valid age between 1 and 120.";
            return;
        }

        // Validate BMI
        if (bmiValue && (
            !Number.isFinite(Number(bmiValue)) ||
            Number(bmiValue) < 1 ||
            Number(bmiValue) > 100
        )) {
            status.textContent = "Please enter a valid BMI value.";
            return;
        }

        // Get latest prediction
        const record = getLatestRecord();
        const predictions = getPredictions(record);

        // Prepare report data
        const payload = {
            patient_name: name,
            age: ageValue || "Not provided",
            gender: gender || "Not provided",
            bmi: bmiValue ? Number(bmiValue) : null,
            bmi_category: bmiCategory,
            water_intake: waterIntake,
            predictions: predictions,
            symptoms: record && Array.isArray(record.symptoms)
                ? record.symptoms
                : []
        };

        button.disabled = true;
        status.textContent = "Generating your PDF report...";

        try {

            // Connect to deployed Flask backend
            const response = await fetch(
                `${API_BASE_URL}/api/health-report`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                }
            );

            if (!response.ok) {
                const errorText = await response.text();

                throw new Error(
                    `Server error ${response.status}: ${errorText}`
                );
            }

            // Verify PDF response
            const contentType =
                response.headers.get("content-type") || "";

            if (!contentType.toLowerCase().includes("application/pdf")) {
                throw new Error(
                    "The server did not return a PDF file."
                );
            }

            // Convert response into PDF blob
            const blob = await response.blob();

            if (!blob.size) {
                throw new Error("The generated PDF is empty.");
            }

            const pdfUrl = URL.createObjectURL(blob);

            // Create download link
            const link = document.createElement("a");

            link.href = pdfUrl;
            link.download = "MedIntel_Health_Report.pdf";

            document.body.appendChild(link);
            link.click();
            link.remove();

            // Release temporary PDF URL
            setTimeout(() => {
                URL.revokeObjectURL(pdfUrl);
            }, 1000);

            status.textContent =
                "Your health report PDF has been generated successfully!";

        } catch (error) {

            console.error("PDF generation failed:", error);

            status.textContent =
                "PDF generation failed: " + error.message;

        } finally {

            button.disabled = false;

        }
    });

});