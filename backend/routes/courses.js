
const express = require("express");
const Course = require("../models/Course");
const authMiddleware = require("../middleware/auth");

const router = express.Router();

router.post("/", authMiddleware, async (req, res) => {
  try {
    const { title, description } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        message: "Course title is required"
      });
    }

    const course = await Course.create({
      title: title.trim(),
      description: description || "",
      userId: req.userId
    });

    res.status(201).json(course);
  } catch (error) {
    res.status(500).json({
      message: "Could not create course"
    });
  }
});

router.get("/", authMiddleware, async (req, res) => {
  try {
    const courses = await Course.find({
      userId: req.userId
    }).sort({ createdAt: -1 });

    res.json(courses);
  } catch (error) {
    res.status(500).json({
      message: "Could not load courses"
    });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const course = await Course.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId
    });

    if (!course) {
      return res.status(404).json({
        message: "Course not found"
      });
    }

    res.json({
      message: "Course deleted successfully"
    });
  } catch (error) {
    res.status(400).json({
      message: "Invalid course ID"
    });
  }
});

module.exports = router;