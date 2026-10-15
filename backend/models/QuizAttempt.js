
const mongoose = require("mongoose");

const quizAttemptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    courseTitle: {
      type: String,
      required: true
    },
    documentTitle: {
      type: String,
      required: true
    },
    questions: [
      {
        id: {
          type: String,
          required: true
        },
        correctAnswer: {
          type: String,
          required: true
        }
      }
    ],
    answers: [
      {
        questionId: String,
        selectedAnswer: String,
        isCorrect: Boolean
      }
    ],
    score: {
      type: Number,
      default: 0
    },
    totalQuestions: {
      type: Number,
      required: true
    },
    percentage: {
      type: Number,
      default: 0
    },
    completed: {
      type: Boolean,
      default: false
    },
    completedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("QuizAttempt", quizAttemptSchema);