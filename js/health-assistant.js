const API_URL =
    "https://medintelai-bz8y.onrender.com/api/health-assistant";

const chatMessages = document.getElementById("chatMessages");
const assistantInput = document.getElementById("assistantInput");
const sendButton = document.querySelector(".chat-input button");

let conversation = [];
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

    const requestConversation = conversation.concat({
        role: "user",
        content: question
    });

    // Keep complete user/assistant turns together when trimming context.
    while (requestConversation.length > 10) {
        requestConversation.splice(0, 2);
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
                messages: requestConversation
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

        if (typeof data.reply !== "string" || !data.reply.trim()) {
            throw new Error(
                "The AI assistant returned an empty response."
            );
        }

        // Remove loading message
        loadingMessage.remove();

        // Display AI response
        addMessage(data.reply, "bot");

        conversation = requestConversation.concat({
            role: "assistant",
            content: data.reply
        });

        while (conversation.length > 10) {
            conversation.splice(0, 2);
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