
const express = require("express");
const fs = require("fs/promises");
const path = require("path");
const { PDFParse } = require("pdf-parse");
const auth = require("../middleware/auth");
const Course = require("../models/Course");
const Document = require("../models/Document");

const router = express.Router();

const stopWords = new Set(
  "the a an and or but if then than is am are was were be been being to of in on at by for from with as it its this that these those there here he she they them their we our you your i me my not no do does did has have had can could will would should may might must also very more most such which who what when where why how about into over after before between through during each other some any all both only own same so up down out because while use used using".split(" ")
);

const headingWords = new Set([
  "chapter",
  "contents",
  "questions",
  "numericals",
  "golden",
  "notes",
  "page",
  "answer",
  "answers",
  "exercise",
  "exercises",
  "review",
  "summary",
  "references",
  "index"
]);

function getWords(text) {
  return text.toLowerCase().match(/\b[a-z][a-z0-9-]*\b/g) || [];
}

function cleanPdfText(text) {
  return text
    .replace(/\u00ad/g, "")
    .replace(/\r/g, "\n")
    .replace(/--\s*\d+\s+of\s+\d+\s*--/gi, " ")
    .replace(/\bpage\s+\d+\b/gi, " ")
    .replace(/\b\d+\s*\|\s*p\s*a\s*g\s*e\b/gi, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/www\.\S+/gi, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function summarizeText(text) {
  const cleaned = cleanPdfText(text);

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => {
      const words = getWords(sentence);

      return (
        words.length >= 5 &&
        words.length <= 100 &&
        /[.!?]$/.test(sentence)
      );
    });

  if (!sentences.length) {
    return "The PDF text is too short to create a useful summary.";
  }

  const frequencies = {};

  for (const word of getWords(cleaned)) {
    if (!stopWords.has(word) && word.length > 2) {
      frequencies[word] = (frequencies[word] || 0) + 1;
    }
  }

  const maxFrequency = Math.max(
    1,
    ...Object.values(frequencies)
  );

  const scored = sentences.map((sentence, index) => {
    const words = getWords(sentence);
    let score = 0;
    let count = 0;

    for (const word of words) {
      if (!stopWords.has(word) && word.length > 2) {
        score += (frequencies[word] || 0) / maxFrequency;
        count++;
      }
    }

    if (count) {
      score /= Math.sqrt(count);
    }

    if (index < Math.ceil(sentences.length * 0.15)) {
      score *= 1.15;
    }

    return { sentence, index, score };
  });

  const count = Math.min(
    12,
    sentences.length,
    Math.max(3, Math.ceil(sentences.length * 0.2))
  );

  const selected = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .sort((a, b) => a.index - b.index);

  const overview = selected
    .slice(0, 3)
    .map((item) => item.sentence)
    .join(" ");

  const keyPoints = selected
    .map((item) => `• ${item.sentence}`)
    .join("\n");

  const questions = selected
    .slice(0, 5)
    .map(
      (item, index) =>
        `${index + 1}. Explain the main idea in: "${item.sentence}"`
    )
    .join("\n");

  return [
    "OVERVIEW",
    overview,
    "",
    "KEY POINTS",
    keyPoints,
    "",
    "REVISION QUESTIONS",
    questions
  ].join("\n");
}

function shuffle(items) {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isUsefulQuizSentence(sentence) {
  const words = getWords(sentence);

  if (words.length < 10 || words.length > 40) {
    return false;
  }

  if (!/[.!?]$/.test(sentence)) {
    return false;
  }

  const lower = sentence.toLowerCase();

  const rejectedPatterns = [
    /\btable of contents\b/i,
    /\bgolden notes\b/i,
    /\bsolved mcqs?\b/i,
    /\ball rights reserved\b/i,
    /\bchapter\s+\d+\b/i,
    /\bcontents\s+chapter\b/i,
    /\bfigure\s+\d+/i,
    /\btable\s+\d+/i,
    /\bpage\s+\d+\b/i,
    /\bwww\./i,
    /https?:\/\//i,
    /\.{3,}/,
    /_{2,}/,
    /\b(?:a|b|c|d)\s*[.)]\s+.{0,30}\b(?:a|b|c|d)\s*[.)]\s+/i
  ];

  if (rejectedPatterns.some((pattern) => pattern.test(lower))) {
    return false;
  }

  const headingCount = words.filter((word) =>
    headingWords.has(word)
  ).length;

  if (headingCount >= 3) {
    return false;
  }

  const letters = sentence.match(/[A-Za-z]/g) || [];

  if (letters.length < sentence.length * 0.45) {
    return false;
  }

  return true;
}

function generateQuiz(text, requestedCount = 10) {
  const cleaned = cleanPdfText(text);

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(isUsefulQuizSentence);

  if (!sentences.length) {
    return [];
  }

  const frequencies = {};

  for (const word of getWords(cleaned)) {
    if (
      !stopWords.has(word) &&
      !headingWords.has(word) &&
      word.length >= 4
    ) {
      frequencies[word] = (frequencies[word] || 0) + 1;
    }
  }

  const validAnswers = Object.keys(frequencies).filter((word) => {
    return (
      word.length >= 4 &&
      !stopWords.has(word) &&
      !headingWords.has(word) &&
      !/^\d+$/.test(word) &&
      frequencies[word] >= 1
    );
  });

  const questions = [];
  const usedAnswers = new Set();
  const usedSentences = new Set();

  const targetCount = Math.min(
    10,
    Math.max(1, Math.floor(Number(requestedCount) || 10))
  );

  for (const sentence of sentences) {
    if (questions.length >= targetCount) {
      break;
    }

    const lowerSentence = sentence.toLowerCase();

    if (usedSentences.has(lowerSentence)) {
      continue;
    }

    const sentenceWords = getWords(sentence);

    const candidates = sentenceWords
      .filter((word) => {
        return (
          validAnswers.includes(word) &&
          !usedAnswers.has(word) &&
          !stopWords.has(word) &&
          !headingWords.has(word) &&
          word.length >= 4 &&
          !/^\d+$/.test(word)
        );
      })
      .sort((a, b) => {
        const frequencyDifference =
          (frequencies[a] || 0) - (frequencies[b] || 0);

        if (frequencyDifference !== 0) {
          return frequencyDifference;
        }

        return b.length - a.length;
      });

    let chosen = null;

    for (const answer of candidates) {
      const escapedAnswer = escapeRegExp(answer);

      const blanked = sentence.replace(
        new RegExp(`\\b${escapedAnswer}\\b`, "i"),
        "_____"
      );

      const remainingWords = getWords(
        blanked.replace(/_____/g, " ")
      );

      if (remainingWords.length < 8) {
        continue;
      }

      if (/chapter|table of contents|golden notes/i.test(blanked)) {
        continue;
      }

      chosen = { answer, blanked };
      break;
    }

    if (!chosen) {
      continue;
    }

    const sentenceWordSet = new Set(sentenceWords);

    
const answerContext = new Set(
  sentenceWords.filter(
    (word) =>
      word.length >= 4 &&
      !stopWords.has(word) &&
      !headingWords.has(word) &&
      word !== chosen.answer
  )
);

const contextScores = {};

for (const candidateSentence of sentences) {
  const candidateWords = getWords(candidateSentence);

  if (!candidateWords.includes(chosen.answer)) {
    continue;
  }

  for (const word of candidateWords) {
    if (
      word !== chosen.answer &&
      word.length >= 4 &&
      !stopWords.has(word) &&
      !headingWords.has(word)
    ) {
      contextScores[word] = (contextScores[word] || 0) + 1;
    }
  }
}

const distractors = validAnswers
  .filter((word) => {
    return (
      word !== chosen.answer &&
      !sentenceWordSet.has(word) &&
      !usedAnswers.has(word) &&
      Math.abs(word.length - chosen.answer.length) <= 5 &&
      contextScores[word] > 0
    );
  })
  .sort((a, b) => {
    const scoreA =
      (contextScores[a] || 0) +
      [...answerContext].filter((word) =>
        sentences.some((sentence) => {
          const words = getWords(sentence);
          return words.includes(a) && words.includes(word);
        })
      ).length;

    const scoreB =
      (contextScores[b] || 0) +
      [...answerContext].filter((word) =>
        sentences.some((sentence) => {
          const words = getWords(sentence);
          return words.includes(b) && words.includes(word);
        })
      ).length;

    return scoreB - scoreA;
  })
  .slice(0, 3);

    if (distractors.length < 3) {
      continue;
    }

    const options = shuffle([
      chosen.answer,
      ...distractors
    ]);

    questions.push({
      id: `q${questions.length + 1}`,
      question: `Fill in the blank: ${chosen.blanked}`,
      options,
      correctAnswer: chosen.answer,
      explanation: `Source sentence: "${sentence}"`
    });

    usedAnswers.add(chosen.answer);
    usedSentences.add(lowerSentence);
  }

  return questions;
}

function generateFlashcards(text, requestedCount = 20) {
  const cleaned = cleanPdfText(text);

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(isUsefulQuizSentence);

  const frequencies = {};

  for (const word of getWords(cleaned)) {
    if (
      !stopWords.has(word) &&
      !headingWords.has(word) &&
      word.length >= 4
    ) {
      frequencies[word] = (frequencies[word] || 0) + 1;
    }
  }

  const flashcards = [];
  const usedAnswers = new Set();
  const usedSentences = new Set();

  const count = Math.min(
    20,
    Math.max(1, Math.floor(Number(requestedCount) || 20))
  );

  for (const sentence of sentences) {
    if (flashcards.length >= count) break;

    const sentenceKey = sentence.toLowerCase();

    if (usedSentences.has(sentenceKey)) continue;

    const sentenceWords = getWords(sentence);

    const candidates = sentenceWords
      .filter((word) =>
        word.length >= 4 &&
        !stopWords.has(word) &&
        !headingWords.has(word) &&
        !usedAnswers.has(word) &&
        frequencies[word]
      )
      .sort((a, b) => {
        const difference =
          frequencies[a] - frequencies[b];

        return difference !== 0
          ? difference
          : b.length - a.length;
      });

    let selected = null;

    for (const answer of candidates) {
      const blanked = sentence.replace(
        new RegExp(`\\b${escapeRegExp(answer)}\\b`, "i"),
        "________"
      );

      if (blanked === sentence) continue;

      if (getWords(blanked.replace(/________/g, "")).length < 8) {
        continue;
      }

      selected = { answer, blanked };
      break;
    }

    if (!selected) continue;

    flashcards.push({
      id: `fc${flashcards.length + 1}`,
      question: `Complete the statement:\n${selected.blanked}`,
      answer: selected.answer,
      explanation: sentence
    });

    usedAnswers.add(selected.answer);
    usedSentences.add(sentenceKey);
  }

  return flashcards;
}
async function getDocumentText(document) {
  const savedText = (document.extractedText || "").trim();

  if (savedText) {
    return savedText;
  }

  const filePath = path.isAbsolute(document.filePath)
    ? document.filePath
    : path.resolve(process.cwd(), document.filePath);

  const buffer = await fs.readFile(filePath);

  const parser = new PDFParse({
    data: new Uint8Array(buffer)
  });

  try {
    const result = await parser.getText();
    return (result.text || "").trim();
  } finally {
    await parser.destroy().catch(() => {});
  }
}

async function findOwnedDocument(req) {
  const course = await Course.findOne({
    _id: req.params.courseId,
    userId: req.userId
  });

  if (!course) {
    return {
      error: "Course not found.",
      status: 404
    };
  }

  const document = await Document.findOne({
    _id: req.params.documentId,
    courseId: course._id,
    userId: req.userId
  });

  if (!document) {
    return {
      error: "PDF document not found.",
      status: 404
    };
  }

  return { course, document };
}

router.post(
  "/summarize/:courseId/:documentId",
  auth,
  async (req, res) => {
    try {
      const found = await findOwnedDocument(req);

      if (found.error) {
        return res.status(found.status).json({
          message: found.error
        });
      }

      const text = await getDocumentText(found.document);

      if (!text) {
        return res.status(400).json({
          message: "No readable text was found in this PDF."
        });
      }

      const maxCharacters = 100000;

      return res.json({
        title: found.document.title,
        summary: summarizeText(text.slice(0, maxCharacters)),
        truncated: text.length > maxCharacters,
        method: "local-extractive"
      });
    } catch (error) {
      console.error("PDF summarization error:", error);

      return res.status(500).json({
        message: "Could not summarize the PDF."
      });
    }
  }
);

router.post(
  "/quiz/:courseId/:documentId",
  auth,
  async (req, res) => {
    try {
      const found = await findOwnedDocument(req);

      if (found.error) {
        return res.status(found.status).json({
          message: found.error
        });
      }

      const text = await getDocumentText(found.document);

      if (!text) {
        return res.status(400).json({
          message: "No readable text was found in this PDF."
        });
      }

      const requestedCount = Number(req.body?.count) || 10;
      const count = Math.min(
        10,
        Math.max(1, Math.floor(requestedCount))
      );

      const questions = generateQuiz(
        text.slice(0, 100000),
        count
      );

      if (!questions.length) {
        return res.status(400).json({
          message:
            "Not enough suitable text was found to create MCQs. Try a text-based PDF with complete sentences."
        });
      }

      return res.json({
        title: found.document.title,
        questions,
        count: questions.length,
        method: "local-text-based"
      });
    } catch (error) {
      console.error("PDF quiz generation error:", error);

      return res.status(500).json({
        message: "Could not generate the quiz. Check the backend terminal."
      });
    }
  }
);

router.post(
  "/flashcards/:courseId/:documentId",
  auth,
  async (req, res) => {
    try {
      const found = await findOwnedDocument(req);

      if (found.error) {
        return res.status(found.status).json({
          message: found.error
        });
      }

      const text = await getDocumentText(found.document);

      if (!text) {
        return res.status(400).json({
          message: "No readable text was found in this PDF."
        });
      }

      const requestedCount = Number(req.body?.count) || 20;

      const flashcards = generateFlashcards(
        text.slice(0, 100000),
        requestedCount
      );

      if (!flashcards.length) {
        return res.status(400).json({
          message:
            "Not enough suitable text was found to create flashcards. Try a text-based PDF with complete sentences."
        });
      }

      return res.json({
        title: found.document.title,
        flashcards,
        count: flashcards.length,
        method: "local-text-based"
      });
    } catch (error) {
      console.error("Flashcard generation error:", error);

      return res.status(500).json({
        message: "Could not generate flashcards."
      });
    }
  }
);
module.exports = router;