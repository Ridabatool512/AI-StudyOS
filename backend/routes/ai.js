const mongoose = require("mongoose");
const QuizAttempt = require("../models/QuizAttempt");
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
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim().replace(/\s+/g, " "))
    .filter((sentence) => sentence.length >= 35)
    .filter((sentence) => sentence.length <= 350)
    .filter(isUsefulQuizSentence);

  const stopWordsForCards = new Set([
    ...stopWords,
    "example",
    "examples",
    "figure",
    "table",
    "chapter",
    "page",
    "shown",
    "following",
    "given",
    "using",
    "used",
    "called",
    "known",
    "also",
    "often",
    "usually",
    "however",
    "therefore",
    "thus",
    "following",
    "figure",
    "section",
    "note",
    "notes",
    "lecture",
    "slides",
    "slide"
  ]);

  const definitionPatterns = [
    /\b(is defined as|are defined as|means|refers to|is called|are called|is known as|can be defined as)\b/i,
    /\b(consists of|is a type of|is a process|is the process|is a technique|is a method|is an algorithm)\b/i,
    /\b(defined as|refers to|known as)\b/i
  ];

  const conceptPatterns = [
    /\b(advantage|disadvantage|purpose|function|characteristic|property|principle|difference|similarity|importance|objective|complexity|steps|types|components|applications|limitations)\b/i,
    /\b(time complexity|space complexity|worst case|best case|average case|data structure|operating system|machine learning|artificial intelligence|database management|computer network)\b/i
  ];

  const frequencies = new Map();

  for (const word of getWords(cleaned)) {
    if (
      word.length >= 4 &&
      !stopWordsForCards.has(word) &&
      !headingWords.has(word)
    ) {
      frequencies.set(word, (frequencies.get(word) || 0) + 1);
    }
  }

  function getKeywords(sentence) {
    return [
      ...new Set(
        getWords(sentence).filter(
          (word) =>
            word.length >= 4 &&
            !stopWordsForCards.has(word) &&
            !headingWords.has(word)
        )
      )
    ];
  }

  function scoreSentence(sentence) {
    const words = getWords(sentence);
    const keywords = getKeywords(sentence);

    if (keywords.length < 4 || words.length < 7) {
      return -1;
    }

    let score = 0;

    if (definitionPatterns.some((pattern) => pattern.test(sentence))) {
      score += 6;
    }

    if (conceptPatterns.some((pattern) => pattern.test(sentence))) {
      score += 3;
    }

    if (/\b(because|since|as a result|in contrast|unlike|whereas)\b/i.test(sentence)) {
      score += 2;
    }

    if (/\b(always|never|only|must|cannot|important|essential|requires)\b/i.test(sentence)) {
      score += 1;
    }

    const distinctKeywords = new Set(keywords).size;
    score += Math.min(distinctKeywords, 8) * 0.3;

    if (words.length >= 12 && words.length <= 35) {
      score += 1;
    }

    if (words.length > 45) {
      score -= 3;
    }

    if (/^(for example|for instance|figure|table|note that)\b/i.test(sentence)) {
      score -= 4;
    }

    if (/^\d+[\).]\s/.test(sentence)) {
      score -= 1;
    }

    return score;
  }

  const candidates = sentences
    .map((sentence) => ({
      sentence,
      score: scoreSentence(sentence),
      keywords: getKeywords(sentence)
    }))
    .filter((item) => item.score >= 3)
    .sort((a, b) => b.score - a.score);

  const count = Math.min(
    20,
    Math.max(1, Math.floor(Number(requestedCount) || 20))
  );

  const flashcards = [];
  const usedSentences = new Set();
  const usedAnswers = new Set();

  for (const item of candidates) {
    if (flashcards.length >= count) break;

    const sentence = item.sentence;
    const sentenceKey = sentence.toLowerCase();

    if (usedSentences.has(sentenceKey)) continue;

    const definitionMatch = sentence.match(
      /^(.*?)\s+(?:is defined as|are defined as|means|refers to|is called|are called|is known as|can be defined as|consists of|is a type of|is a process|is the process|is a technique|is a method|is an algorithm)\s+(.*)$/i
    );

    let question = "";
    let answer = "";
    let type = "";

    if (definitionMatch && definitionMatch[1].trim().length >= 2) {
      const concept = definitionMatch[1].trim();
      const explanation = definitionMatch[2].trim().replace(/[.!?]+$/, "");

      if (
        concept.length <= 100 &&
        explanation.length >= 10 &&
        !usedAnswers.has(concept.toLowerCase())
      ) {
        question = `What is ${concept}?`;
        answer = explanation;
        type = "definition";
      }
    }

    if (!question) {
      const keywords = item.keywords
        .filter((word) => !usedAnswers.has(word.toLowerCase()))
        .sort((a, b) => {
          const frequencyDifference =
            (frequencies.get(a) || 0) - (frequencies.get(b) || 0);

          return frequencyDifference !== 0
            ? frequencyDifference
            : b.length - a.length;
        });

      for (const keyword of keywords) {
        const expression = new RegExp(
          `\\b${escapeRegExp(keyword)}\\b`,
          "i"
        );

        const blanked = sentence.replace(expression, "________");

        if (blanked === sentence) continue;

        if (getWords(blanked.replace(/________/g, "")).length < 5) {
          continue;
        }

        question = `Complete the key concept:\n${blanked}`;
        answer = keyword;
        type = "fill-in-the-blank";
        break;
      }
    }

    if (!question || !answer) continue;

    const wordCount = getWords(sentence).length;

    const difficulty =
      item.score >= 8 && wordCount >= 18
        ? "Hard"
        : item.score >= 5
          ? "Medium"
          : "Easy";

    flashcards.push({
      id: `fc${flashcards.length + 1}`,
      type,
      difficulty,
      question,
      answer,
      explanation: sentence,
      sourceText: sentence
    });

    usedAnswers.add(answer.toLowerCase());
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

      
const attempt = await QuizAttempt.create({
  userId: req.userId,
  courseId: found.course._id,
  documentId: found.document._id,
  courseTitle: found.course.title,
  documentTitle: found.document.title,
  questions: questions.map((question) => ({
    id: question.id,
    correctAnswer: question.correctAnswer
  })),
  totalQuestions: questions.length
});

return res.json({
  title: found.document.title,
  attemptId: attempt._id,
  questions: questions.map(({ correctAnswer, ...question }) => question),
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

router.post("/quiz-attempts/:attemptId/submit", auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.attemptId)) {
      return res.status(400).json({
        message: "Invalid quiz attempt ID."
      });
    }

    const attempt = await QuizAttempt.findOne({
      _id: req.params.attemptId,
      userId: req.userId
    });

    if (!attempt) {
      return res.status(404).json({
        message: "Quiz attempt not found."
      });
    }

    if (attempt.completed) {
      return res.status(409).json({
        message: "This quiz has already been submitted."
      });
    }

    const submittedAnswers = req.body?.answers;

    if (
      !submittedAnswers ||
      typeof submittedAnswers !== "object" ||
      Array.isArray(submittedAnswers)
    ) {
      return res.status(400).json({
        message: "Please submit your quiz answers."
      });
    }

    const questionIds = attempt.questions.map((question) => question.id);
    const submittedIds = Object.keys(submittedAnswers);

    if (
      submittedIds.length !== questionIds.length ||
      !questionIds.every((id) =>
        Object.prototype.hasOwnProperty.call(submittedAnswers, id)
      ) ||
      submittedIds.some((id) => !questionIds.includes(id))
    ) {
      return res.status(400).json({
        message: "Please answer every question in this quiz."
      });
    }

    let score = 0;

    const results = attempt.questions.map((question) => {
      const selectedAnswer = submittedAnswers[question.id];

      const isValidAnswer =
        typeof selectedAnswer === "string" &&
        selectedAnswer.length <= 500 &&
        selectedAnswer.trim().length > 0;

      if (!isValidAnswer) {
        throw new Error("INVALID_ANSWER");
      }

      const isCorrect =
        selectedAnswer === question.correctAnswer;

      if (isCorrect) {
        score++;
      }

      return {
        questionId: question.id,
        selectedAnswer,
        correctAnswer: question.correctAnswer,
        isCorrect
      };
    });

    attempt.answers = results.map((result) => ({
      questionId: result.questionId,
      selectedAnswer: result.selectedAnswer,
      isCorrect: result.isCorrect
    }));

    attempt.score = score;
    attempt.percentage = Math.round(
      (score / attempt.totalQuestions) * 100
    );
    attempt.completed = true;
    attempt.completedAt = new Date();

    await attempt.save();

    return res.json({
      message: "Quiz result saved successfully.",
      attemptId: attempt._id,
      score: attempt.score,
      totalQuestions: attempt.totalQuestions,
      percentage: attempt.percentage,
      completedAt: attempt.completedAt,
      results
    });
  } catch (error) {
    if (error.message === "INVALID_ANSWER") {
      return res.status(400).json({
        message: "One or more answers are invalid."
      });
    }

    console.error("Quiz submission error:", error);

    return res.status(500).json({
      message: "Could not save the quiz result."
    });
  }
});

router.get("/quiz-history", auth, async (req, res) => {
  try {
    const attempts = await QuizAttempt.find({
      userId: req.userId,
      completed: true
    }).sort({ completedAt: -1 });

    const totalAttempts = attempts.length;

    const totalScore = attempts.reduce(
      (sum, attempt) => sum + attempt.score,
      0
    );

    const totalQuestions = attempts.reduce(
      (sum, attempt) => sum + attempt.totalQuestions,
      0
    );

    const averageScore = totalQuestions
      ? Math.round((totalScore / totalQuestions) * 100)
      : 0;

    return res.json({
      statistics: {
        totalAttempts,
        averageScore,
        totalQuestions
      },
      attempts: attempts.map((attempt) => ({
        id: attempt._id,
        courseId: attempt.courseId,
        documentId: attempt.documentId,
        courseTitle: attempt.courseTitle,
        documentTitle: attempt.documentTitle,
        score: attempt.score,
        totalQuestions: attempt.totalQuestions,
        percentage: attempt.percentage,
        completedAt: attempt.completedAt
      }))
    });
  } catch (error) {
    console.error("Quiz history error:", error);

    return res.status(500).json({
      message: "Could not load quiz history."
    });
  }
});


router.get("/learning-insights", auth, async (req, res) => {
  try {
    const attempts = await QuizAttempt.find({
      userId: req.userId,
      completed: true
    }).sort({ completedAt: -1 });

    if (attempts.length === 0) {
      return res.json({
        hasData: false,
        summary: {
          totalAttempts: 0,
          averageScore: 0,
          weakAreas: 0
        },
        recommendations: [],
        recentPerformance: [],
        message: "Complete a practice quiz to receive personalized learning insights."
      });
    }

    const totalScore = attempts.reduce(
      (sum, attempt) => sum + attempt.score,
      0
    );

    const totalQuestions = attempts.reduce(
      (sum, attempt) => sum + attempt.totalQuestions,
      0
    );

    const averageScore = totalQuestions
      ? Math.round((totalScore / totalQuestions) * 100)
      : 0;

    const documentMap = new Map();

    for (const attempt of attempts) {
      const key = `${attempt.courseId}_${attempt.documentId}`;

      if (!documentMap.has(key)) {
        documentMap.set(key, {
          courseId: attempt.courseId,
          documentId: attempt.documentId,
          courseTitle: attempt.courseTitle,
          documentTitle: attempt.documentTitle,
          attempts: []
        });
      }

      documentMap.get(key).attempts.push(attempt);
    }

    const recommendations = Array.from(documentMap.values())
      .map((item) => {
        const history = item.attempts;

        const score = history.reduce(
          (sum, attempt) => sum + attempt.score,
          0
        );

        const questions = history.reduce(
          (sum, attempt) => sum + attempt.totalQuestions,
          0
        );

        const percentage = questions
          ? Math.round((score / questions) * 100)
          : 0;

        const latestAttempt = history[0];

        const latestScore = latestAttempt.totalQuestions
          ? Math.round(
              (latestAttempt.score / latestAttempt.totalQuestions) * 100
            )
          : 0;

        const previousAttempts = history.slice(1);

        let previousAverage = null;

        if (previousAttempts.length > 0) {
          const previousScore = previousAttempts.reduce(
            (sum, attempt) => sum + attempt.score,
            0
          );

          const previousQuestions = previousAttempts.reduce(
            (sum, attempt) => sum + attempt.totalQuestions,
            0
          );

          previousAverage = previousQuestions
            ? Math.round((previousScore / previousQuestions) * 100)
            : 0;
        }

        let priority = "Low";
        let message = "";
        let nextSteps = [];
        let progress = "First recorded result";

        if (previousAverage !== null) {
          const difference = latestScore - previousAverage;

          if (difference >= 5) {
            progress = "Improving";
          } else if (difference <= -5) {
            progress = "Needs attention";
          } else {
            progress = "Stable";
          }
        }

        if (percentage < 40) {
          priority = "High";
          message = `You are having difficulty with ${item.documentTitle}. Your average score is ${percentage}%. Focus on rebuilding your understanding before attempting another quiz.`;

          nextSteps = [
            "Review the PDF summary and key concepts.",
            "Study one small section at a time.",
            "Retake a short practice quiz and review incorrect answers."
          ];
        } else if (percentage < 60) {
          priority = "High";
          message = `Your average score in ${item.documentTitle} is ${percentage}%. You have an opportunity to strengthen your understanding.`;

          nextSteps = [
            "Revise the main concepts from this PDF.",
            "Review the explanations for questions you answered incorrectly.",
            "Take another practice quiz to check your understanding."
          ];
        } else if (percentage < 80) {
          priority = "Medium";
          message = `You have a reasonable foundation in ${item.documentTitle}, with an average score of ${percentage}%. Focus on improving consistency.`;

          nextSteps = [
            "Review the questions you previously missed.",
            "Create flashcards for difficult concepts.",
            "Practise another quiz and aim for at least 80%."
          ];
        } else {
          priority = "Low";
          message = `You are performing well in ${item.documentTitle}, with an average score of ${percentage}%. Continue revising to maintain your progress.`;

          nextSteps = [
            "Use flashcards to reinforce key concepts.",
            "Try a new practice quiz to test retention.",
            "Move on to another topic if you feel confident."
          ];
        }

        if (previousAverage !== null && latestScore < previousAverage) {
          nextSteps.unshift(
            `Your latest score was ${latestScore}%, compared with ${previousAverage}% on earlier attempts. Revisit the concepts you found difficult.`
          );
        } else if (
          previousAverage !== null &&
          latestScore > previousAverage
        ) {
          nextSteps.unshift(
            `Your latest score was ${latestScore}%, up from ${previousAverage}% on earlier attempts. Keep practising to maintain this improvement.`
          );
        }

        return {
          courseId: item.courseId,
          documentId: item.documentId,
          courseTitle: item.courseTitle,
          documentTitle: item.documentTitle,
          averageScore: percentage,
          latestScore,
          previousAverage,
          progress,
          attempts: history.length,
          priority,
          message,
          nextSteps
        };
      })
      .sort((a, b) => {
        if (a.averageScore !== b.averageScore) {
          return a.averageScore - b.averageScore;
        }

        return b.attempts - a.attempts;
      });

    const recentPerformance = attempts.slice(0, 5).map((attempt) => ({
      courseTitle: attempt.courseTitle,
      documentTitle: attempt.documentTitle,
      score: attempt.score,
      totalQuestions: attempt.totalQuestions,
      percentage: attempt.totalQuestions
        ? Math.round(
            (attempt.score / attempt.totalQuestions) * 100
          )
        : 0,
      completedAt: attempt.completedAt
    }));

    return res.json({
      hasData: true,
      summary: {
        totalAttempts: attempts.length,
        averageScore,
        weakAreas: recommendations.filter(
          (item) => item.averageScore < 60
        ).length
      },
      recommendations,
      recentPerformance
    });
  } catch (error) {
    console.error("Learning insights error:", error);

    return res.status(500).json({
      message: "Could not load learning insights."
    });
  }
});

module.exports = router;