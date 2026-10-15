
const express = require("express");
const { GoogleGenAI } = require("@google/genai");
const authMiddleware = require("../middleware/auth");
const Course = require("../models/Course");
const Document = require("../models/Document");

const router = express.Router();

const genAI = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function generateAnswer(prompt) {
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await genAI.models.generateContent({
        model,
        contents: prompt,
      });

      return result.text;
    } catch (error) {
      const status = error.status || error.code;
      const errorText = `${error.message || ""} ${JSON.stringify(error.error || {})}`;

      const temporaryError =
        status === 503 ||
        status === 429 ||
        status === 500 ||
        /UNAVAILABLE|high demand|overloaded|RESOURCE_EXHAUSTED/i.test(
          errorText
        );

      if (!temporaryError || attempt === 2) {
        throw error;
      }

      await sleep(1000 * Math.pow(2, attempt));
    }
  }
}

router.post(
  "/:courseId/:documentId",
  authMiddleware,
  async (req, res) => {
    try {
      const { courseId, documentId } = req.params;
      const { message } = req.body;

      if (!message || typeof message !== "string" || !message.trim()) {
        return res.status(400).json({
          message: "Please enter a question.",
        });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          message: "Gemini API key is not configured.",
        });
      }

      const course = await Course.findOne({
        _id: courseId,
        userId: req.userId,
      });

      if (!course) {
        return res.status(404).json({
          message: "Course not found.",
        });
      }

      const document = await Document.findOne({
        _id: documentId,
        courseId: course._id,
        userId: req.userId,
      });

      if (!document) {
        return res.status(404).json({
          message: "PDF not found in this course.",
        });
      }

      const pdfText = document.extractedText;

      if (!pdfText || !pdfText.trim()) {
        return res.status(400).json({
          message:
            "No extracted text is available for this PDF. Please upload the PDF again.",
        });
      }

      const prompt = `
You are AI Study Assistant, a helpful tutor.

The student is studying the course: "${course.title}".
The selected PDF is: "${document.title}".

RULES:
1. Answer using the provided PDF content.
2. Explain concepts in simple, student-friendly language.
3. Use examples when helpful.
4. If the answer is not present in the PDF, clearly say that the PDF does not contain enough information to answer.
5. Do not invent facts or pretend something is written in the PDF when it is not.
6. Clearly label information that goes beyond the PDF.
7. Format answers using paragraphs or numbered steps when appropriate.

PDF CONTENT:
${pdfText.slice(0, 80000)}

STUDENT'S QUESTION:
${message.trim()}
`;

      const answer = await generateAnswer(prompt);

      if (!answer) {
        return res.status(502).json({
          message: "The AI returned an empty answer. Please try again.",
        });
      }

      return res.json({
        answer,
        courseTitle: course.title,
        documentTitle: document.title,
      });
    } catch (error) {
      console.error("AI Study Assistant error:", error.message);

      const errorText = `${error.message || ""} ${JSON.stringify(error.error || {})}`;
      const status = error.status || error.code;

      if (
        status === 503 ||
        /UNAVAILABLE|high demand|overloaded/i.test(errorText)
      ) {
        return res.status(503).json({
          message:
            "The AI model is temporarily overloaded. Please try again in a minute.",
        });
      }

      if (
        status === 429 ||
        /RESOURCE_EXHAUSTED|quota exceeded|rate limit/i.test(errorText)
      ) {
        return res.status(429).json({
          message:
            "The AI request limit has been reached. Check your Gemini API quota and try again later.",
        });
      }

      return res.status(500).json({
        message:
          "Unable to answer your question right now. Check the backend terminal for details.",
      });
    }
  }
);

module.exports = router;