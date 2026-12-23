const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json; charset=utf-8"
};

function respond(status, body) {
    return new Response(JSON.stringify(body), {
        status,
        headers: CORS_HEADERS
    });
}

function delay(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
}

export default async function handler(request) {
    if (request.method === "OPTIONS") {
        return new Response(null, {
            status: 204,
            headers: CORS_HEADERS
        });
    }

    if (request.method !== "POST") {
        return respond(405, {
            success: false,
            message: "Use POST to search hospitals."
        });
    }

    let input;

    try {
        input = await request.json();
    } catch {
        return respond(400, {
            success: false,
            message: "Please provide valid JSON data."
        });
    }

    if (!input || typeof input !== "object" || Array.isArray(input)) {
        return respond(400, {
            success: false,
            message: "Please provide valid JSON data."
        });
    }

    const location = typeof input.location === "string"
        ? input.location.trim()
        : "";
    const parseCoordinate = value => {
        if (typeof value !== "number" && typeof value !== "string") {
            return NaN;
        }

        if (typeof value === "string" && !value.trim()) {
            return NaN;
        }

        return Number(value);
    };
    const latitude = parseCoordinate(input.latitude);
    const longitude = parseCoordinate(input.longitude);

    if (!location || location.length > 150) {
        return respond(400, {
            success: false,
            message: "Please enter a valid city or area."
        });
    }

    if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        return respond(400, {
            success: false,
            message: "Please provide valid location coordinates."
        });
    }

    const query = `
[out:json][timeout:8];
(
  nwr["amenity"="hospital"](around:5000,${latitude},${longitude});
  nwr["healthcare"="hospital"](around:5000,${latitude},${longitude});
);
out center tags;
`;
    const body = new URLSearchParams({ data: query });
    let lastError = "OpenStreetMap is temporarily unavailable.";

    for (let attempt = 0; attempt < 3; attempt++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8500);

        try {
            const response = await fetch(OVERPASS_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "Accept": "application/json",
                    "User-Agent": "MedIntelAI/1.0 (https://silver-figolla-6465f9.netlify.app)"
                },
                body,
                signal: controller.signal
            });

            if (!response.ok) {
                lastError = `OpenStreetMap returned HTTP ${response.status}.`;

                if (
                    (response.status === 429 || response.status >= 500) &&
                    attempt < 2
                ) {
                    await delay(500 * (2 ** attempt));
                    continue;
                }

                console.error("Netlify hospital function failed:", lastError);

                return respond(502, {
                    success: false,
                    message: "Hospital search service is temporarily unavailable. Please try again later."
                });
            }

            let osmData;

            try {
                osmData = await response.json();
            } catch {
                lastError = "OpenStreetMap returned an invalid response.";

                if (attempt < 2) {
                    await delay(500 * (2 ** attempt));
                    continue;
                }

                break;
            }

            if (!Array.isArray(osmData.elements)) {
                return respond(502, {
                    success: false,
                    message: "OpenStreetMap returned an invalid hospital list."
                });
            }

            const hospitals = osmData.elements
                .map(item => {
                    const tags = item.tags || {};
                    const lat = item.lat ?? item.center?.lat;
                    const lon = item.lon ?? item.center?.lon;

                    if (
                        !Number.isFinite(Number(lat)) ||
                        !Number.isFinite(Number(lon))
                    ) {
                        return null;
                    }

                    const address = [
                        tags["addr:housenumber"],
                        tags["addr:street"],
                        tags["addr:suburb"],
                        tags["addr:city"] || tags["addr:town"]
                    ].filter(Boolean).join(", ");

                    return {
                        id: `${item.type}-${item.id}`,
                        name: tags.name || tags["name:en"] ||
                            "Unnamed hospital",
                        type: "Hospital",
                        address: address || "Address not available",
                        latitude: Number(lat),
                        longitude: Number(lon)
                    };
                })
                .filter(Boolean);

            const uniqueHospitals = [
                ...new Map(
                    hospitals.map(hospital => [hospital.id, hospital])
                ).values()
            ].sort((a, b) => a.name.localeCompare(b.name));

            return respond(200, {
                success: true,
                location,
                count: uniqueHospitals.length,
                hospitals: uniqueHospitals
            });
        } catch (error) {
            lastError = error.name === "AbortError"
                ? "OpenStreetMap search timed out."
                : "Could not connect to OpenStreetMap.";

            if (error.name === "AbortError" || attempt === 2) {
                break;
            }

            await delay(500 * (2 ** attempt));
        } finally {
            clearTimeout(timeout);
        }
    }

    console.error("Netlify hospital function failed:", lastError);

    return respond(502, {
        success: false,
        message: "Hospital search service is temporarily unavailable. Please try again later."
    });
}
