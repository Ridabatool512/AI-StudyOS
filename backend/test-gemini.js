
require("dotenv").config();

async function testGemini() {
  if (!process.env.GEMINI_API_KEY) {
    console.log("GEMINI_API_KEY is missing from .env");
    return;
  }

  try {
    const { GoogleGenAI } = await import("@google/genai");

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
    });

    const model =
      process.env.GEMINI_MODEL || "gemini-3.8-flash";

    const response = await ai.models.generateContent({
      model,
      contents: "Reply with exactly: Gemini connection successful",
    });

    console.log("Gemini test response:");
    console.log(response.text || "No text returned");
  } catch (error) {
    console.log("Gemini connection test failed.");
    console.log(error.message);
  }
}

testGemini();