
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const mongoose = require("mongoose");
const { PDFParse } = require("pdf-parse");
const Document = require("../models/Document");
const Course = require("../models/Course");
const authMiddleware = require("../middleware/auth");

const router = express.Router();

const uploadDirectory = path.join(__dirname, "..", "uploads");

fs.mkdirSync(uploadDirectory, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDirectory);
  },
  filename: (req, file, cb) => {
    cb(
      null,
      `${Date.now()}-${Math.round(Math.random() * 1e9)}${path
        .extname(file.originalname)
        .toLowerCase()}`
    );
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    if (extension === ".pdf" && file.mimetype === "application/pdf") {
      return cb(null, true);
    }

    cb(new Error("Only PDF files are allowed."));
  }
});

router.post(
  "/:courseId",
  authMiddleware,
  (req, res, next) => {
    upload.single("document")(req, res, (error) => {
      if (error) {
        return res.status(400).json({
          message: error.message || "File upload failed."
        });
      }

      next();
    });
  },
  async (req, res) => {
    let parser;

    try {
      if (!mongoose.isValidObjectId(req.params.courseId)) {
        return res.status(400).json({
          message: "Invalid course ID."
        });
      }

      const course = await Course.findOne({
        _id: req.params.courseId,
        userId: req.userId
      });

      if (!course) {
        return res.status(404).json({
          message: "Course not found."
        });
      }

      if (!req.file) {
        return res.status(400).json({
          message: "Please select a PDF file."
        });
      }

      const pdfData = new Uint8Array(fs.readFileSync(req.file.path));

      parser = new PDFParse({
        data: pdfData
      });

      const result = await parser.getText();
      const extractedText = (result.text || "").trim();

      await parser.destroy();
      parser = null;

      const document = await Document.create({
        title: path.parse(req.file.originalname).name,
        originalName: req.file.originalname,
        filePath: req.file.filename,
        mimeType: req.file.mimetype,
        size: req.file.size,
        courseId: course._id,
        userId: req.userId,
        extractedText
      });

      res.status(201).json({
        message: "PDF uploaded and text extracted successfully.",
        document: {
          id: document._id,
          title: document.title,
          originalName: document.originalName,
          size: document.size,
          courseId: document.courseId,
          hasExtractedText: Boolean(extractedText),
          extractedTextLength: extractedText.length
        }
      });
    } catch (error) {
      if (parser) {
        try {
          await parser.destroy();
        } catch (cleanupError) {}
      }

      if (req.file && fs.existsSync(req.file.path)) {
        try {
          fs.unlinkSync(req.file.path);
        } catch (cleanupError) {}
      }

      console.error("PDF upload or extraction error:", error.message);

      res.status(500).json({
        message: "Could not upload or extract text from the PDF."
      });
    }
  }
);

router.get("/:courseId", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.courseId)) {
      return res.status(400).json({
        message: "Invalid course ID."
      });
    }

    const course = await Course.findOne({
      _id: req.params.courseId,
      userId: req.userId
    });

    if (!course) {
      return res.status(404).json({
        message: "Course not found."
      });
    }

    const documents = await Document.find({
      courseId: course._id,
      userId: req.userId
    }).sort({ createdAt: -1 });

    res.json(
      documents.map((document) => ({
        id: document._id,
        title: document.title,
        originalName: document.originalName,
        size: document.size,
        createdAt: document.createdAt,
        hasExtractedText: Boolean(document.extractedText),
        extractedTextLength: (document.extractedText || "").length
      }))
    );
  } catch (error) {
    console.error("Load documents error:", error.message);

    res.status(500).json({
      message: "Could not load documents."
    });
  }
});

router.delete("/:courseId/:documentId", authMiddleware, async (req, res) => {
  try {
    if (
      !mongoose.isValidObjectId(req.params.courseId) ||
      !mongoose.isValidObjectId(req.params.documentId)
    ) {
      return res.status(400).json({
        message: "Invalid course or document ID."
      });
    }

    const document = await Document.findOne({
      _id: req.params.documentId,
      courseId: req.params.courseId,
      userId: req.userId
    });

    if (!document) {
      return res.status(404).json({
        message: "Document not found."
      });
    }

    const filePath = path.join(uploadDirectory, document.filePath);

    await document.deleteOne();

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    res.json({
      message: "PDF deleted successfully."
    });
  } catch (error) {
    console.error("Delete document error:", error.message);

    res.status(500).json({
      message: "Could not delete the PDF."
    });
  }
});

module.exports = router;