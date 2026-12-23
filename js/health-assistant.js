const API_URL =
    "https://medintelai-bz8y.onrender.com/api/health-assistant";

const chatMessages = document.getElementById("chatMessages");
const assistantInput = document.getElementById("assistantInput");
const sendButton = document.querySelector(".chat-input button");

const conversation = [];
let isSending = false;


// Display chat messages safely
function addMessage(text, sender) {
    const message = document.createElement("div");

    message.className =
        sender === "user"
            ? "chat-message user-message"
            : "chat-message bot-message";

    message.textContent = text;

    chatMessages.appendChild(message);
    chatMessages.scrollTop = chatMessages.scrollHeight;

    return message;
}


// Send question to deployed Flask backend
window.sendMessage = async function () {

    if (isSending) return;

    const question = assistantInput.value.trim();

    if (!question) return;

    // Display user's message
    assistantInput.value = "";
    addMessage(question, "user");

    conversation.push({
        role: "user",
        content: question
    });

    // Keep recent conversation context
    while (conversation.length > 10) {
        conversation.shift();
    }

    isSending = true;

    assistantInput.disabled = true;
    sendButton.disabled = true;

    const loadingMessage = addMessage(
        "Thinking... Please wait.",
        "bot"
    );

    try {

        const response = await fetch(API_URL, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                messages: conversation
            })
        });

        // Safely read the backend response
        const responseText = await response.text();

        let data;

        try {
            data = JSON.parse(responseText);
        } catch {
            throw new Error(
                "The backend returned an invalid response. Please try again."
            );
        }

        if (!response.ok || !data.success) {
            throw new Error(
                data.message ||
                `Server error (${response.status}). Please try again.`
            );
        }

        if (!data.reply) {
            throw new Error(
                "The AI assistant returned an empty response."
            );
        }

        // Remove loading message
        loadingMessage.remove();

        // Display AI response
        addMessage(data.reply, "bot");

        // Save AI response in conversation history
        conversation.push({
            role: "assistant",
            content: data.reply
        });

        while (conversation.length > 10) {
            conversation.shift();
        }

    } catch (error) {

        loadingMessage.remove();

        console.error(
            "AI Health Assistant error:",
            error
        );

        let errorMessage;

        if (error instanceof TypeError) {

            errorMessage =
                "Unable to connect to the server. " +
                "Please check your internet connection and try again.";

        } else {

            errorMessage =
                error.message ||
                "Something went wrong. Please try again.";
        }

        addMessage(errorMessage, "bot");

    } finally {

        isSending = false;

        assistantInput.disabled = false;
        sendButton.disabled = false;

        assistantInput.focus();
    }
};