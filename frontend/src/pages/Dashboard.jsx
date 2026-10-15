import { useEffect, useState } from "react";
import axios from "axios";

import {
  BookOpen,
  BrainCircuit,
  FileText,
  Plus,
  Upload,
  Trash2,
  LogOut,
  Sparkles,
  GraduationCap,
  LoaderCircle,
  X,
  CheckCircle2,
  AlertCircle,
  FileQuestion,
  Layers3,
  MessageCircle,
} from "lucide-react";

const API_URL = "http://localhost:5000/api";

function Dashboard() {
  
  const [user, setUser] = useState(null);
  const [courses, setCourses] = useState([]);
  const [courseTitle, setCourseTitle] = useState("");
  const [courseDescription, setCourseDescription] = useState("");
  const [selectedFiles, setSelectedFiles] = useState({});
  const [documents, setDocuments] = useState({});
  const [summaries, setSummaries] = useState({});
  const [summarizing, setSummarizing] = useState({});
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [loading, setLoading] = useState(true);
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [uploading, setUploading] = useState({});
  const [deleting, setDeleting] = useState({});
  const [activeSummary, setActiveSummary] = useState(null);
  const [quizLoading, setQuizLoading] = useState({});
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [flashcardLoading, setFlashcardLoading] = useState({});
  const [activeFlashcards, setActiveFlashcards] = useState(null);
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [showFlashcardAnswer, setShowFlashcardAnswer] = useState(false);
  const [learningStats, setLearningStats] = useState({
  
  totalAttempts: 0,
  averageScore: 0,
  totalQuestions: 0,
});

const [quizHistory, setQuizHistory] = useState([]);
const [historyLoading, setHistoryLoading] = useState(true);

const [learningInsights, setLearningInsights] = useState(null);
const [insightsLoading, setInsightsLoading] = useState(false);

const [activeChat, setActiveChat] = useState(null);
const [chatMessages, setChatMessages] = useState([]);
const [chatInput, setChatInput] = useState("");
const [chatLoading, setChatLoading] = useState(false);
  const token = localStorage.getItem("token");
  const headers = { Authorization: `Bearer ${token}` };

 useEffect(() => {
if (!token) {
window.location.href = "/login";
return;
}

loadDashboard();
}, []);


  function showMessage(text, type = "success") {
    setMessage(text);
    setMessageType(type);
  }
async function loadQuizHistory() {
setHistoryLoading(true);

try {
const response = await axios.get(
`${API_URL}/ai/quiz-history`,
{ headers }
);


setLearningStats({
  totalAttempts: response.data.statistics?.totalAttempts || 0,
  averageScore: response.data.statistics?.averageScore || 0,
  totalQuestions: response.data.statistics?.totalQuestions || 0,
});

setQuizHistory(Array.isArray(response.data.attempts) ? response.data.attempts : []);


} catch (error) {
showMessage(
error.response?.data?.message ||
"Could not load your quiz history.",
"error"
);
} finally {
setHistoryLoading(false);
}
}

async function loadLearningInsights() {
  setInsightsLoading(true);

  try {
    const response = await axios.get(
      `${API_URL}/ai/learning-insights`,
      { headers }
    );

    const payload = response.data || {};
    const data = payload.insights && typeof payload.insights === "object"
      ? payload.insights
      : payload;

    const toList = (value) => {
      if (Array.isArray(value)) {
        return value.filter((item) => item !== null && item !== undefined && item !== "");
      }

      if (typeof value === "string" && value.trim()) {
        return value
          .split(/\n|•|;(?=\s)/)
          .map((item) => item.replace(/^[-*\d.\s]+/, "").trim())
          .filter(Boolean);
      }

      if (value && typeof value === "object") {
        const knownListKeys = ["items", "results", "recommendations", "strengths", "weaknesses"];
        for (const key of knownListKeys) {
          if (Array.isArray(value[key])) return toList(value[key]);
        }
        return Object.entries(value).map(([title, description]) => ({ title, description }));
      }

      return [];
    };

    const toUniqueList = (value) => {
      const seen = new Set();
      return toList(value).filter((item) => {
        const text = formatInsight(item).trim();
        const key = text.toLocaleLowerCase();
        if (!text || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    setLearningInsights({
      message: typeof data.message === "string" ? data.message : "",
      strengths: toUniqueList(data.strengths),
      weaknesses: toUniqueList(data.weaknesses),
      recommendations: toUniqueList(data.recommendations),
    });
  } catch (error) {
    showMessage(
      error.response?.data?.message ||
        "Could not load learning insights.",
      "error"
    );
  } finally {
    setInsightsLoading(false);
  }
}

  async function loadDashboard() {
    try {
      const [userResponse, coursesResponse] = await Promise.all([
        axios.get(`${API_URL}/users/me`, { headers }),
        axios.get(`${API_URL}/courses`, { headers }),
      ]);

      setUser(userResponse.data);
      setCourses(Array.isArray(coursesResponse.data) ? coursesResponse.data : (coursesResponse.data?.courses || []));

      await Promise.all([
  ...(Array.isArray(coursesResponse.data) ? coursesResponse.data : (coursesResponse.data?.courses || [])).map((course) =>
    loadDocuments(course._id || course.id)
  ),
  loadQuizHistory(),
]);
    } catch (error) {
      showMessage(
        error.response?.data?.message || "Could not load your dashboard.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadDocuments(courseId) {
    try {
      const response = await axios.get(
        `${API_URL}/documents/${courseId}`,
        { headers }
      );

      setDocuments((previous) => ({
        ...previous,
        [courseId]: Array.isArray(response.data) ? response.data : (response.data?.documents || []),
      }));
    } catch {
      showMessage("Could not load course PDFs.", "error");
    }
  }

  async function createCourse(event) {
    event.preventDefault();
    setMessage("");
    setCreatingCourse(true);

    try {
      const response = await axios.post(
        `${API_URL}/courses`,
        {
          title: courseTitle.trim(),
          description: courseDescription.trim(),
        },
        { headers }
      );

      const course = response.data.course || response.data;

      setCourses((previous) => [course, ...previous]);
      setCourseTitle("");
      setCourseDescription("");
      showMessage("Your new course is ready.");
    } catch (error) {
      showMessage(
        error.response?.data?.message || "Could not create course.",
        "error"
      );
    } finally {
      setCreatingCourse(false);
    }
  }

  async function uploadPDF(event, courseId) {
    event.preventDefault();

    const form = event.currentTarget;
    const file = selectedFiles[courseId];

    if (!file) {
      showMessage("Please select a PDF first.", "error");
      return;
    }

    if (
      !file.name.toLowerCase().endsWith(".pdf") ||
      (file.type && file.type !== "application/pdf")
    ) {
      showMessage("Please select a valid PDF file.", "error");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showMessage("Your PDF must be 10 MB or smaller.", "error");
      return;
    }

    const formData = new FormData();
    formData.append("document", file);

    setUploading((previous) => ({
      ...previous,
      [courseId]: true,
    }));

    try {
      await axios.post(
        `${API_URL}/documents/${courseId}`,
        formData,
        { headers }
      );

      setSelectedFiles((previous) => ({
        ...previous,
        [courseId]: null,
      }));

      form.reset();
      await loadDocuments(courseId);
      showMessage("PDF uploaded successfully.");
    } catch (error) {
      showMessage(
        error.response?.data?.message || "PDF upload failed.",
        "error"
      );
    } finally {
      setUploading((previous) => ({
        ...previous,
        [courseId]: false,
      }));
    }
  }

  async function summarizePDF(courseId, document) {
    const documentId = document._id || document.id;
    const summaryKey = `${courseId}-${documentId}`;

    setSummarizing((previous) => ({
      ...previous,
      [summaryKey]: true,
    }));

    setMessage("");

    try {
      const response = await axios.post(
        `${API_URL}/ai/summarize/${courseId}/${documentId}`,
        {},
        { headers }
      );

      setSummaries((previous) => ({
        ...previous,
        [summaryKey]: response.data,
      }));

      setActiveSummary(summaryKey);
      showMessage("Your AI study notes are ready.");
    } catch (error) {
      showMessage(
        error.response?.data?.message ||
          "Could not summarize this PDF. Check that the backend is running.",
        "error"
      );
    } finally {
      setSummarizing((previous) => ({
        ...previous,
        [summaryKey]: false,
      }));
    }
  }

  async function deletePDF(courseId, document) {
    const documentId = document._id || document.id;

    if (!window.confirm("Delete this PDF permanently?")) return;

    const deleteKey = `${courseId}-${documentId}`;

    setDeleting((previous) => ({
      ...previous,
      [deleteKey]: true,
    }));

    try {
      await axios.delete(
        `${API_URL}/documents/${courseId}/${documentId}`,
        { headers }
      );

      setDocuments((previous) => ({
        ...previous,
        [courseId]: (previous[courseId] || []).filter(
          (item) => (item._id || item.id) !== documentId
        ),
      }));

      setSummaries((previous) => {
        const updated = { ...previous };
        delete updated[deleteKey];
        return updated;
      });

      if (activeSummary === deleteKey) setActiveSummary(null);
      if (activeQuiz?.quizKey === deleteKey) closeQuiz();
      if (activeFlashcards?.flashcardKey === deleteKey) closeFlashcards();

      showMessage("PDF deleted successfully.");
    } catch (error) {
      showMessage(
        error.response?.data?.message || "Could not delete this PDF.",
        "error"
      );
    } finally {
      setDeleting((previous) => ({
        ...previous,
        [deleteKey]: false,
      }));
    }
  }

  async function deleteCourse(courseId) {
    if (
      !window.confirm(
        "Delete this course? Make sure you no longer need its study materials."
      )
    ) {
      return;
    }

    try {
      await axios.delete(`${API_URL}/courses/${courseId}`, { headers });

      setCourses((previous) =>
        previous.filter((course) => (course._id || course.id) !== courseId)
      );

      setDocuments((previous) => {
        const updated = { ...previous };
        delete updated[courseId];
        return updated;
      });

      setSummaries((previous) => {
        const updated = { ...previous };

        Object.keys(updated).forEach((key) => {
          if (key.startsWith(`${courseId}-`)) delete updated[key];
        });

        return updated;
      });

      if (activeSummary?.startsWith(`${courseId}-`)) {
        setActiveSummary(null);
      }

      if (activeQuiz?.quizKey?.startsWith(`${courseId}-`)) closeQuiz();

      if (activeFlashcards?.flashcardKey?.startsWith(`${courseId}-`)) {
        closeFlashcards();
      }

      showMessage("Course deleted successfully.");
    } catch (error) {
      showMessage(
        error.response?.data?.message || "Could not delete this course.",
        "error"
      );
    }
  }

  function logout() {
    localStorage.removeItem("token");
    window.location.href = "/login";
  }

  function formatSize(bytes = 0) {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

function openChat(courseId, document) {
  setActiveChat({
    courseId,
    documentId: document._id || document.id,
    title: document.title,
  });

  setChatMessages([
    {
      role: "assistant",
      content: `Hi! I'm your AI Study Assistant. Ask me anything about "${document.title}". I'll use the content of your PDF to help explain concepts in simple words.`,
    },
  ]);

  setChatInput("");
  setChatLoading(false);
}

function closeChat() {
  setActiveChat(null);
  setChatMessages([]);
  setChatInput("");
  setChatLoading(false);
}

async function sendChatMessage(event) {
  event.preventDefault();

  const question = chatInput.trim();

  if (!question || !activeChat || chatLoading) return;

  setChatMessages((previous) => [
    ...previous,
    { role: "user", content: question },
  ]);

  setChatInput("");
  setChatLoading(true);

  try {
    const response = await axios.post(
      `${API_URL}/chat/${activeChat.courseId}/${activeChat.documentId}`,
      { message: question },
      { headers }
    );

    setChatMessages((previous) => [
      ...previous,
      {
        role: "assistant",
        content: formatInsight(response.data.answer) || "I could not find an answer in the response. Please try asking in a different way.",
      },
    ]);
  } catch (error) {
    setChatMessages((previous) => [
      ...previous,
      {
        role: "assistant",
        content:
          error.response?.data?.message ||
          "Sorry, I couldn't answer that question. Please check your connection and try again.",
      },
    ]);
  } finally {
    setChatLoading(false);
  }
}
  function closeSummary() {
    setActiveSummary(null);
  }

  async function generateQuiz(courseId, document) {
    const documentId = document._id || document.id;
    const quizKey = `${courseId}-${documentId}`;

    setQuizLoading((previous) => ({
      ...previous,
      [quizKey]: true,
    }));

    setMessage("");

    try {
      const response = await axios.post(
        `${API_URL}/ai/quiz/${courseId}/${documentId}`,
        { count: 10 },
        { headers }
      );

      if (!response.data.questions?.length) {
        showMessage(
          "No quiz questions could be generated from this PDF.",
          "error"
        );
        return;
      }

      setQuizAnswers({});
      setQuizSubmitted(false);
      setActiveQuiz({
  ...response.data,
  quizKey,
  courseId,
  documentId
});
    } catch (error) {
      showMessage(
        error.response?.data?.message ||
          "Could not generate the quiz. Check that the backend quiz route is ready.",
        "error"
      );
    } finally {
      setQuizLoading((previous) => ({
        ...previous,
        [quizKey]: false,
      }));
    }
  }

  function closeQuiz() {
    setActiveQuiz(null);
    setQuizAnswers({});
    setQuizSubmitted(false);
  }

  async function generateFlashcards(courseId, document) {
    const documentId = document._id || document.id;
    const flashcardKey = `${courseId}-${documentId}`;

    setFlashcardLoading((previous) => ({
      ...previous,
      [flashcardKey]: true,
    }));

    setMessage("");

    try {
      const response = await axios.post(
        `${API_URL}/ai/flashcards/${courseId}/${documentId}`,
        { count: 20 },
        { headers }
      );

      if (!response.data.flashcards?.length) {
        showMessage(
          "No suitable flashcards could be generated from this PDF.",
          "error"
        );
        return;
      }

      setFlashcardIndex(0);
      setShowFlashcardAnswer(false);
      setActiveFlashcards({ ...response.data, flashcardKey });
    } catch (error) {
      showMessage(
        error.response?.data?.message ||
          "Could not generate flashcards. Check that the backend is running.",
        "error"
      );
    } finally {
      setFlashcardLoading((previous) => ({
        ...previous,
        [flashcardKey]: false,
      }));
    }
  }


async function submitQuizAnswers() {
  if (!activeQuiz || quizSubmitting || quizSubmitted) {
    return;
  }

  setQuizSubmitting(true);
  setMessage("");

  try {
    const response = await axios.post(
      `${API_URL}/ai/quiz-attempts/${activeQuiz.attemptId}/submit`,
      { answers: quizAnswers },
      { headers }
    );

    setActiveQuiz((previous) => ({
      ...previous,
      result: response.data,
    }));

    setQuizSubmitted(true);

    await loadQuizHistory();
    await loadLearningInsights();

    showMessage("Quiz result saved successfully.", "success");
  } catch (error) {
    showMessage(
      error.response?.data?.message ||
        "Could not save your quiz result.",
      "error"
    );
  } finally {
    setQuizSubmitting(false);
  }
}



  function closeFlashcards() {
    setActiveFlashcards(null);
    setFlashcardIndex(0);
    setShowFlashcardAnswer(false);
  }

  function moveFlashcard(direction) {
    if (!activeFlashcards) return;

    const nextIndex = flashcardIndex + direction;

    if (
      nextIndex < 0 ||
      nextIndex >= activeFlashcards.flashcards.length
    ) {
      return;
    }

    setFlashcardIndex(nextIndex);
    setShowFlashcardAnswer(false);
  }

  if (loading) {
    return (
      <main className="loading-screen">
        <div className="loading-brand">
          <BrainCircuit size={30} />
        </div>
        <LoaderCircle className="spin" size={24} />
        <p>Preparing your study space...</p>
      </main>
    );
  }

  const totalDocuments = Object.values(documents).reduce(
    (total, items) => total + (Array.isArray(items) ? items.length : 0),
    0
  );

  const currentSummary = activeSummary ? summaries[activeSummary] : null;

  return (
    <main className="app-shell">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
        * { box-sizing: border-box; }
        :root { color-scheme: light; }
        body { margin: 0; background: #f5f6f1; color: #24342b; font-family: 'DM Sans', sans-serif; }
        button, input, textarea { font: inherit; }
        button { transition: background .2s ease, border-color .2s ease, color .2s ease, transform .2s ease, box-shadow .2s ease; }
        button:disabled { opacity: .62; cursor: not-allowed; }
        .app-shell { min-height: 100vh; background: radial-gradient(ellipse at 12% 0%, rgba(76, 125, 91, .08), transparent 34%), #f5f6f1; }
        .topbar { min-height: 76px; padding: 12px 6%; display: flex; align-items: center; justify-content: space-between; gap: 20px; background: rgba(255,255,255,.9); border-bottom: 1px solid #e3e8df; position: sticky; top: 0; z-index: 5; backdrop-filter: blur(14px); }
        .brand, .topbar-right, .welcome-chip, .section-heading, .summary-heading, .course-top, .documents-title span { display: flex; align-items: center; }
        .brand { gap: 12px; }
        .brand-icon { width: 42px; height: 42px; display: grid; place-items: center; border-radius: 13px; color: white; background: linear-gradient(140deg,#4d805e,#2e5b40); box-shadow: 0 7px 18px rgba(45,91,63,.18); }
        .brand-name { font: 800 19px 'Manrope',sans-serif; letter-spacing: -.6px; color: #24392b; }
        .brand-name span { color: #4d805e; }
        .topbar-right { gap: 15px; }
        .topbar-label { color: #788579; font-size: 13px; }
        .logout-btn, .secondary-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 1px solid #dfe6dc; border-radius: 10px; padding: 10px 14px; background: white; color: #4c5d50; cursor: pointer; font-size: 13px; font-weight: 700; }
        .logout-btn:hover, .secondary-btn:hover { background: #f0f6ef; border-color: #a9c4ad; color: #2f6542; }
        .main-content { max-width: 1440px; margin: 0 auto; padding: 38px 6% 70px; }
        .welcome-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; flex-wrap: wrap; margin-bottom: 29px; }
        .eyebrow { margin: 0 0 10px; color: #4d805e; text-transform: uppercase; letter-spacing: 1.8px; font-size: 11px; font-weight: 800; }
        .page-title { font: 800 clamp(27px,3vw,36px) 'Manrope',sans-serif; letter-spacing: -1.3px; margin: 0; color: #25382b; }
        .page-subtitle { color: #778579; margin: 9px 0 0; font-size: 14px; line-height: 1.7; max-width: 620px; }
        .welcome-chip { gap: 10px; border: 1px solid #e1e9df; border-radius: 13px; padding: 11px 15px; background: white; max-width: 100%; }
        .avatar { width: 37px; height: 37px; flex-shrink: 0; border-radius: 11px; display: grid; place-items: center; background: #e8f1e7; color: #386b48; font-weight: 800; }
        .welcome-chip strong, .welcome-chip small { display: block; overflow-wrap: anywhere; }
        .welcome-chip strong { font-size: 13px; }
        .welcome-chip small { color: #788579; margin-top: 3px; font-size: 11px; }
        .stats-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 16px; margin-bottom: 28px; }
        .stat-card { display: flex; align-items: center; gap: 15px; min-width: 0; padding: 21px; background: white; border: 1px solid #e3e8df; border-radius: 17px; box-shadow: 0 4px 15px rgba(40,65,44,.025); }
        .stat-icon { width: 45px; height: 45px; flex-shrink: 0; display: grid; place-items: center; border-radius: 13px; }
        .stat-icon.purple { color: #477653; background: #eaf3e8; }
        .stat-icon.blue { color: #3f7180; background: #eaf3f4; }
        .stat-icon.green { color: #397a58; background: #e7f4eb; }
        .stat-number { font: 800 24px 'Manrope',sans-serif; line-height: 1.1; color: #293d2e; }
        .stat-label { color: #788579; font-size: 12px; margin-top: 5px; }
        .notice { display: flex; align-items: flex-start; gap: 9px; padding: 13px 15px; margin-bottom: 22px; border: 1px solid #d5e7d6; background: #f0f8ef; color: #2e6b43; border-radius: 11px; font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
        .notice.error { border-color: #f0d4d0; background: #fff4f1; color: #a33c30; }
        .create-panel { padding: 25px; background: white; border: 1px solid #e3e8df; border-radius: 18px; margin-bottom: 36px; box-shadow: 0 4px 15px rgba(40,65,44,.025); }
        .section-heading { gap: 12px; margin-bottom: 20px; }
        .section-icon { width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center; color: #3e704d; background: #eaf3e8; flex-shrink: 0; }
        .section-heading h2 { font: 800 18px 'Manrope',sans-serif; letter-spacing: -.4px; margin: 0; color: #293d2e; }
        .section-heading p { margin: 5px 0 0; font-size: 12px; color: #788579; line-height: 1.5; }
        .create-form { display: grid; grid-template-columns: 1fr 1.4fr auto; align-items: start; gap: 12px; }
        .field { width: 100%; min-width: 0; border: 1px solid #dfe6dc; border-radius: 10px; background: #fbfcf9; padding: 12px 13px; color: #293d2e; font-size: 13px; outline: none; }
        .field:focus { border-color: #7ea587; box-shadow: 0 0 0 3px rgba(77,128,94,.12); background: white; }
        .field::placeholder { color: #9aa59a; }
        .primary-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-radius: 10px; padding: 12px 16px; color: white; background: linear-gradient(135deg,#4d805e,#315f41); box-shadow: 0 5px 12px rgba(49,95,65,.14); cursor: pointer; font-size: 12px; font-weight: 800; }
        .primary-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 8px 17px rgba(49,95,65,.2); }
        .courses-title-row { display: flex; align-items: end; justify-content: space-between; gap: 16px; margin-bottom: 18px; }
        .courses-title-row h2 { font: 800 22px 'Manrope',sans-serif; letter-spacing: -.6px; margin: 0; color: #293d2e; }
        .courses-title-row p { margin: 6px 0 0; color: #788579; font-size: 13px; }
        .count-pill { background: #eaf3e8; color: #3d704b; border-radius: 20px; padding: 7px 11px; font-size: 11px; font-weight: 800; white-space: nowrap; }
        .course-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 19px; }
        .course-card { min-width: 0; padding: 22px; border: 1px solid #e3e8df; border-radius: 17px; background: white; transition: transform .2s,box-shadow .2s,border-color .2s; }
        .course-card:hover { transform: translateY(-2px); border-color: #bfd2c0; box-shadow: 0 12px 28px rgba(32,61,38,.06); }
        .course-top { justify-content: space-between; gap: 12px; }
        .course-symbol { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 13px; color: #3e704d; background: #eaf3e8; }
        .icon-btn { width: 35px; height: 35px; display: grid; place-items: center; border: 1px solid #efdfdc; border-radius: 10px; color: #a65b51; background: #fff9f7; cursor: pointer; flex-shrink: 0; }
        .icon-btn:hover { color: #a33c30; background: #fff0ec; border-color: #e9c9c3; }
        .course-card h3 { font: 800 18px 'Manrope',sans-serif; letter-spacing: -.4px; overflow-wrap: anywhere; margin: 17px 0 7px; color: #293d2e; }
        .course-description { color: #788579; font-size: 12px; line-height: 1.7; min-height: 40px; margin: 0; overflow-wrap: anywhere; }
        .course-divider { border: 0; border-top: 1px solid #edf0e9; margin: 20px 0; }
        .documents-title { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; font-size: 13px; font-weight: 800; color: #354b39; }
        .documents-title span { gap: 7px; }
        .mini-count { color: #718073; background: #f0f3ed; padding: 4px 8px; border-radius: 20px; font-size: 10px; }
        .upload-box { border: 1px dashed #cbdac8; border-radius: 12px; background: #f9fbf7; padding: 12px; margin-bottom: 13px; }
        .upload-box input { display: block; width: 100%; min-width: 0; color: #718073; font-size: 11px; margin-bottom: 10px; }
        .upload-box input::file-selector-button { border: 1px solid #d8e4d5; border-radius: 7px; background: white; padding: 7px 9px; color: #3d704b; font-weight: 700; font-size: 11px; margin-right: 8px; cursor: pointer; }
        .upload-btn { width: 100%; display: flex; justify-content: center; align-items: center; gap: 8px; padding: 10px; border: 1px solid #d5e3d2; border-radius: 9px; background: white; color: #3d704b; font-size: 12px; font-weight: 800; cursor: pointer; }
        .upload-btn:hover:not(:disabled) { background: #eef6ec; border-color: #b4cdb2; }
        .empty-documents { display: flex; flex-direction: column; align-items: center; gap: 7px; padding: 20px 10px; border-radius: 11px; background: #f9fbf7; color: #788579; text-align: center; font-size: 12px; }
        .empty-documents svg { color: #9db4a0; }
        .empty-documents p { margin: 0; }
        .document-row { min-width: 0; border: 1px solid #e6ebe2; border-radius: 12px; padding: 12px; margin-top: 9px; background: white; }
        .document-info { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .pdf-icon { width: 37px; height: 40px; flex-shrink: 0; display: grid; place-items: center; border-radius: 9px; background: #fff0ec; color: #bd5b4c; }
        .document-name { min-width: 0; flex: 1; }
        .document-name strong { display: block; color: #354b39; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
        .document-name small { display: block; margin-top: 3px; color: #8b978b; font-size: 10px; }
        .document-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 12px; }
        .ai-btn { flex: 1 1 100px; min-width: 0; display: inline-flex; justify-content: center; align-items: center; gap: 7px; padding: 9px 8px; border: 1px solid #dbe7d8; border-radius: 8px; background: #f5f9f3; color: #3d704b; cursor: pointer; font-size: 11px; font-weight: 800; }
        .ai-btn:hover:not(:disabled) { background: #eaf3e8; border-color: #bfd4bc; }
        .delete-doc-btn { display: inline-flex; justify-content: center; align-items: center; gap: 5px; border: 1px solid #efdfdc; border-radius: 8px; background: white; color: #a65b51; padding: 8px 10px; cursor: pointer; font-size: 11px; font-weight: 700; }
        .delete-doc-btn:hover:not(:disabled) { background: #fff0ec; }
        .summary-backdrop { position: fixed; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center; padding: 20px; background: rgba(23,39,27,.52); backdrop-filter: blur(5px); }
        .summary-modal { width: 100%; max-width: 800px; max-height: 88vh; overflow: auto; border: 1px solid #e0e8dc; border-radius: 20px; background: white; box-shadow: 0 30px 90px rgba(17,35,21,.25); }
        .summary-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 23px 25px; border-bottom: 1px solid #edf0e9; background: linear-gradient(120deg,#f8fbf6,#fff); }
        .summary-heading { gap: 12px; min-width: 0; }
        .summary-heading h2 { margin: 0; font: 800 20px 'Manrope',sans-serif; color: #293d2e; overflow-wrap: anywhere; }
        .summary-heading p { margin: 5px 0 0; color: #788579; font-size: 12px; overflow-wrap: anywhere; }
        .summary-body { padding: 25px; color: #48564a; font-size: 13px; line-height: 1.9; overflow-wrap: anywhere; }
        .summary-body h1, .summary-body h2, .summary-body h3 { color: #293d2e; font-family: 'Manrope',sans-serif; line-height: 1.5; }
        .summary-warning { padding: 11px 13px; border-radius: 9px; background: #fff7e7; color: #8a5a10; font-size: 11px; line-height: 1.6; margin-bottom: 16px; }
        .chat-modal { width: 100%; max-width: 760px; height: min(720px,88vh); display: flex; flex-direction: column; overflow: hidden; border: 1px solid #e0e8dc; border-radius: 20px; background: white; box-shadow: 0 30px 90px rgba(17,35,21,.25); }
        .chat-messages { flex: 1; min-height: 0; overflow-y: auto; padding: 22px; display: flex; flex-direction: column; gap: 15px; }
        .chat-message { max-width: 85%; padding: 13px 15px; border-radius: 14px; font-size: 13px; line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; }
        .chat-message.assistant { align-self: flex-start; background: #f0f6ed; color: #354b39; border: 1px solid #e0eadb; border-bottom-left-radius: 4px; }
        .chat-message.user { align-self: flex-end; background: #3f704e; color: white; border-bottom-right-radius: 4px; }
        .chat-loading { padding: 0 22px 12px; color: #788579; font-size: 12px; }
        .chat-form { display: flex; align-items: flex-end; gap: 10px; padding: 16px; border-top: 1px solid #edf0e9; background: #fff; }
        .chat-input { flex: 1; min-width: 0; max-height: 120px; resize: vertical; border: 1px solid #dfe6dc; border-radius: 12px; padding: 12px 14px; outline: none; color: #293d2e; background: #fbfcf9; font-size: 13px; line-height: 1.6; }
        .chat-input:focus { border-color: #7ea587; box-shadow: 0 0 0 3px rgba(77,128,94,.12); }
        .chat-send { min-height: 44px; min-width: 46px; padding: 10px; }
        .flashcard-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0 0 16px; }
        .difficulty-badge, .flashcard-type { display: inline-flex; align-items: center; padding: 5px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
        .difficulty-easy { background: #e7f6ec; color: #237a43; }
        .difficulty-medium { background: #fff3d6; color: #946200; }
        .difficulty-hard { background: #fde8e7; color: #b42318; }
        .flashcard-type { background: #f0f3ed; color: #4b5b4d; }
        .flashcard-source { margin-top: 16px; padding: 14px; border: 1px solid #dfe6dc; border-radius: 12px; text-align: left; background: #fbfcf9; }
        .flashcard-source strong { display: block; margin-bottom: 7px; font-size: 13px; }
        .flashcard-source p { margin: 0; line-height: 1.7; overflow-wrap: anywhere; }
        .empty-state { text-align: center; padding: 55px 20px; background: white; border: 1px dashed #cbdac8; border-radius: 17px; }
        .empty-state-icon { width: 60px; height: 60px; display: grid; place-items: center; margin: 0 auto 17px; border-radius: 18px; background: #eaf3e8; color: #3e704d; }
        .empty-state h3 { margin: 0; font: 800 18px 'Manrope',sans-serif; color: #293d2e; }
        .empty-state p { color: #788579; font-size: 13px; line-height: 1.7; }
        .loading-screen { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 17px; color: #788579; background: #f5f6f1; font-size: 13px; }
        .loading-brand { width: 57px; height: 57px; display: grid; place-items: center; border-radius: 17px; background: #3f704e; color: white; margin-bottom: 5px; }
        .spin { animation: spin 1s linear infinite; color: #4d805e; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @media (max-width: 900px) { .create-form { grid-template-columns: 1fr 1fr; } .create-form .primary-btn { grid-column: 1 / -1; } .course-grid { grid-template-columns: 1fr; } }
        @media (max-width: 600px) { .topbar { min-height: 66px; padding: 12px 18px; } .brand-name { font-size: 16px; } .brand-icon { width: 37px; height: 37px; } .topbar-label { display: none; } .logout-btn { padding: 9px; } .main-content { padding: 28px 16px 45px; } .welcome-row { gap: 18px; } .welcome-chip { width: 100%; } .stats-grid { grid-template-columns: 1fr; gap: 10px; } .stat-card { padding: 15px; } .create-panel { padding: 18px; } .create-form { grid-template-columns: 1fr; } .create-form .primary-btn { grid-column: auto; } .courses-title-row h2 { font-size: 19px; } .course-card { padding: 17px; } .summary-backdrop { padding: 10px; } .summary-modal { max-height: 92vh; border-radius: 15px; } .summary-header, .summary-body { padding: 17px; } .summary-heading h2 { font-size: 17px; } .document-actions { display: grid; grid-template-columns: 1fr 1fr; } .ai-btn { min-height: 38px; } .chat-modal { height: 92vh; border-radius: 15px; } .chat-messages { padding: 15px; } .chat-message { max-width: 94%; } .chat-form { padding: 12px; } }


        /* ===== AI-StudyOS: editorial forest + warm terracotta theme ===== */
        :root {
          color-scheme: light;
          --paper: #f6f2e9;
          --paper-soft: #fbf9f4;
          --ink: #26372d;
          --muted: #7d8275;
          --forest: #355744;
          --forest-deep: #233c30;
          --sage: #dce5d5;
          --sage-strong: #a9b99c;
          --clay: #bd765d;
          --clay-soft: #f5e4dc;
          --gold: #c6a568;
          --line: rgba(53, 73, 55, .13);
          --shadow-soft: 0 14px 38px rgba(49, 57, 39, .075);
        }

        html { scroll-behavior: smooth; }
        body {
          background: var(--paper);
          color: var(--ink);
          font-family: 'DM Sans', sans-serif;
        }
        .app-shell {
          isolation: isolate;
          position: relative;
          overflow: hidden;
          background:
            radial-gradient(ellipse at 8% 10%, rgba(191, 143, 111, .13), transparent 27%),
            radial-gradient(ellipse at 92% 24%, rgba(136, 158, 120, .15), transparent 28%),
            linear-gradient(180deg, #f8f5ed 0%, #f3f0e7 52%, #f8f6f0 100%);
        }
        .app-shell::before {
          content: '';
          position: absolute;
          z-index: -1;
          pointer-events: none;
          top: 180px;
          right: -125px;
          width: 340px;
          height: 340px;
          border-radius: 48% 52% 62% 38%;
          background: linear-gradient(145deg, rgba(189,118,93,.12), rgba(198,165,104,.04));
          filter: blur(2px);
          animation: studyOrb 15s ease-in-out infinite alternate;
        }
        .app-shell::after {
          content: '';
          position: absolute;
          z-index: -1;
          pointer-events: none;
          left: -150px;
          bottom: 8%;
          width: 320px;
          height: 320px;
          border-radius: 50%;
          background: rgba(169,185,156,.15);
          filter: blur(12px);
        }
        .topbar {
          background: rgba(250, 248, 242, .86);
          border-bottom: 1px solid rgba(53,73,55,.12);
          box-shadow: 0 4px 24px rgba(38,55,45,.025);
        }
        .brand-icon {
          border-radius: 15px;
          background: linear-gradient(145deg, #476b50, #263f31);
          box-shadow: 0 8px 20px rgba(38,63,49,.2);
        }
        .brand-name { color: #26372d; }
        .brand-name span { color: var(--clay); }
        .main-content { position: relative; z-index: 1; }
        .welcome-row {
          position: relative;
          isolation: isolate;
          overflow: hidden;
          align-items: center;
          min-height: 245px;
          padding: clamp(26px, 4vw, 46px);
          margin-bottom: 28px;
          border: 1px solid rgba(255,255,255,.36);
          border-radius: 27px;
          background:
            linear-gradient(100deg, rgba(34,55,42,.95) 0%, rgba(47,73,54,.88) 48%, rgba(60,76,53,.58) 100%),
            url('https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=1800&q=85') center 48% / cover;
          box-shadow: 0 22px 55px rgba(38,55,45,.14);
          animation: riseIn .7s cubic-bezier(.2,.7,.2,1) both;
        }
        .welcome-row::after {
          content: '';
          position: absolute;
          z-index: -1;
          width: 260px;
          height: 260px;
          right: 7%;
          top: -105px;
          border: 1px solid rgba(255,255,255,.19);
          border-radius: 50%;
          box-shadow: 0 0 0 28px rgba(255,255,255,.035), 0 0 0 58px rgba(255,255,255,.025);
        }
        .welcome-row .eyebrow { color: #e0bd8c; letter-spacing: 2.4px; }
        .welcome-row .page-title { color: #fffaf0; font-size: clamp(32px, 4vw, 48px); letter-spacing: -1.9px; }
        .welcome-row .page-subtitle { max-width: 570px; color: rgba(255,250,240,.77); }
        .welcome-chip {
          position: relative;
          z-index: 1;
          border: 1px solid rgba(255,255,255,.24);
          background: rgba(255,255,255,.12);
          color: #fffaf0;
          backdrop-filter: blur(16px);
          box-shadow: 0 10px 30px rgba(0,0,0,.08);
        }
        .welcome-chip small { color: rgba(255,250,240,.7); }
        .avatar { background: #e7d3b0; color: #3e503b; }
        .stats-grid { gap: 16px; }
        .stat-card {
          position: relative;
          overflow: hidden;
          padding: 22px;
          border: 1px solid rgba(53,73,55,.1);
          border-radius: 19px;
          background: rgba(255,253,248,.86);
          box-shadow: 0 8px 24px rgba(49,57,39,.035);
          backdrop-filter: blur(8px);
          animation: riseIn .65s cubic-bezier(.2,.7,.2,1) both;
          transition: transform .28s ease, box-shadow .28s ease, border-color .28s ease;
        }
        .stat-card:nth-child(2) { animation-delay: .08s; }
        .stat-card:nth-child(3) { animation-delay: .16s; }
        .stat-card::after {
          content: '';
          position: absolute;
          width: 72px;
          height: 72px;
          top: -37px;
          right: -28px;
          border-radius: 50%;
          background: rgba(169,185,156,.16);
          transition: transform .35s ease;
        }
        .stat-card:hover {
          transform: translateY(-5px);
          border-color: rgba(79,111,78,.25);
          box-shadow: var(--shadow-soft);
        }
        .stat-card:hover::after { transform: scale(1.6); }
        .stat-icon { border-radius: 14px; }
        .stat-icon.purple { color: #765a42; background: #f1e6d8; }
        .stat-icon.blue { color: #6d7654; background: #e9eddf; }
        .stat-icon.green { color: #3f704e; background: #e1ebdf; }
        .stat-number { color: var(--forest-deep); }
        .stat-label { color: var(--muted); }
        .create-panel, .course-card {
          border: 1px solid rgba(53,73,55,.11);
          border-radius: 21px;
          background: rgba(255,253,248,.9);
          box-shadow: 0 9px 28px rgba(49,57,39,.04);
          backdrop-filter: blur(9px);
          transition: transform .28s ease, box-shadow .28s ease, border-color .28s ease;
        }
        .create-panel { padding: clamp(20px, 3vw, 30px); }
        .create-panel:hover { box-shadow: 0 14px 35px rgba(49,57,39,.07); }
        .section-icon, .course-symbol {
          color: var(--forest);
          background: var(--sage);
          border-radius: 14px;
        }
        .section-heading h2, .courses-title-row h2, .course-card h3,
        .summary-heading h2, .summary-body h1, .summary-body h2, .summary-body h3 {
          color: var(--forest-deep);
        }
        .section-heading p, .courses-title-row p, .course-description { color: var(--muted); }
        .field, .chat-input {
          border: 1px solid rgba(53,73,55,.16);
          border-radius: 12px;
          background: #fbfaf5;
          color: var(--ink);
          transition: border-color .2s ease, box-shadow .2s ease, background .2s ease;
        }
        .field:focus, .chat-input:focus {
          border-color: #8ca083;
          background: white;
          box-shadow: 0 0 0 4px rgba(140,160,131,.16);
        }
        .primary-btn {
          border-radius: 12px;
          background: linear-gradient(135deg, #476b50, #2b4835);
          box-shadow: 0 8px 18px rgba(43,72,53,.18);
          transition: transform .22s ease, box-shadow .22s ease, filter .22s ease;
        }
        .primary-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          filter: saturate(1.08);
          box-shadow: 0 12px 24px rgba(43,72,53,.24);
        }
        .secondary-btn, .logout-btn {
          border-color: rgba(53,73,55,.15);
          background: rgba(255,253,248,.88);
          color: #45594a;
          border-radius: 11px;
        }
        .secondary-btn:hover, .logout-btn:hover {
          border-color: #a6b99f;
          background: #eaf0e4;
          color: #2c5037;
          transform: translateY(-1px);
        }
        .count-pill, .mini-count { background: #e7ecdf; color: #496447; }
        .course-card { padding: 24px; }
        .course-card:hover {
          transform: translateY(-5px);
          border-color: rgba(93,125,88,.35);
          box-shadow: 0 18px 40px rgba(49,57,39,.09);
        }
        .course-card h3 { letter-spacing: -.55px; }
        .course-divider { border-color: rgba(53,73,55,.1); }
        .upload-box { border-color: #c8d4be; background: #f8f8f0; }
        .upload-btn { border-color: #d1ddc8; color: #3f6847; background: #fffdf8; }
        .upload-btn:hover:not(:disabled) { background: #eaf1e5; border-color: #9eb397; }
        .document-row { border-color: rgba(53,73,55,.12); border-radius: 13px; background: #fffdf8; }
        .pdf-icon { color: #a95f4d; background: var(--clay-soft); }
        .ai-btn { border-radius: 9px; }
        .ai-btn:hover:not(:disabled) { transform: translateY(-1px); }
        .notice { border-radius: 13px; background: #eaf2e5; border-color: #d3e0ca; color: #355b3d; }
        .notice.error { background: #f8e8e1; border-color: #ebc9bc; color: #9b4938; }
        .summary-backdrop { background: rgba(32,47,36,.56); backdrop-filter: blur(10px); }
        .summary-modal, .chat-modal {
          border: 1px solid rgba(255,255,255,.65);
          border-radius: 23px;
          box-shadow: 0 32px 90px rgba(23,37,27,.28);
        }
        .summary-header { background: linear-gradient(120deg,#f5f1e6,#fffdf8); }
        .summary-header, .summary-body, .chat-form { border-color: rgba(53,73,55,.1); }
        .chat-message.assistant { background: #eef2e8; color: #354b39; border-color: #dfe7d8; }
        .chat-message.user { background: #3f6348; }
        .empty-state { background: rgba(255,253,248,.86); border-color: #c8d4be; }
        .empty-state-icon { background: #e7ecdf; color: #496447; }
        .loading-screen { background: var(--paper); }
        .loading-brand { background: #355744; }
        .spin { color: var(--clay); }
        .icon-btn { background: #fff6f1; border-color: #eed8cf; color: #a95f4d; }
        .icon-btn:hover { background: #f5e4dc; border-color: #ddb5a5; color: #8d493b; }
        ::selection { background: #d7e3cd; color: #26372d; }
        :focus-visible { outline: 3px solid rgba(189,118,93,.45); outline-offset: 3px; }
        @keyframes riseIn {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes studyOrb {
          from { transform: translate3d(0,0,0) rotate(0deg); }
          to { transform: translate3d(-24px,22px,0) rotate(12deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; scroll-behavior: auto !important; transition-duration: .01ms !important; }
        }
        @media (max-width: 600px) {
          .welcome-row { min-height: auto; padding: 25px 21px; border-radius: 20px; background-position: 62% center; }
          .welcome-row .page-title { font-size: 32px; }
          .welcome-chip { background: rgba(255,255,255,.13); }
          .stat-card { border-radius: 16px; }
          .course-card { padding: 18px; }
        }

      `}</style>

      <header className="topbar">
        <div className="brand">
          <div className="brand-icon"><BrainCircuit size={23} /></div>
          <div className="brand-name">AI-Study<span>OS</span></div>
        </div>

        <div className="topbar-right">
          <span className="topbar-label">Your personal learning space</span>
          <button className="logout-btn" onClick={logout} type="button">
            <LogOut size={15} /> Logout
          </button>
        </div>
      </header>

      <div className="main-content">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">YOUR LEARNING WORKSPACE</p>
            <h1 className="page-title">Your study space.</h1>
            <p className="page-subtitle">
              Organize your subjects, upload lecture notes, and turn your PDFs
              into AI-powered study material.
            </p>
          </div>

          {user && (
            <div className="welcome-chip">
              <div className="avatar">
                {(user.name || "S").charAt(0).toUpperCase()}
              </div>
              <div>
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </div>
            </div>
          )}
        </section>

        <section className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon purple"><BookOpen size={22} /></div>
            <div>
              <div className="stat-number">{courses.length}</div>
              <div className="stat-label">Your courses</div>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon blue"><FileText size={22} /></div>
            <div>
              <div className="stat-number">{totalDocuments}</div>
              <div className="stat-label">Uploaded PDFs</div>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon green"><Sparkles size={22} /></div>
            <div>
              <div className="stat-number">{Object.keys(summaries).length}</div>
              <div className="stat-label">AI summaries generated</div>
            </div>
          </div>
        </section>

        {message && (
          <div
            role="status"
            className={`notice ${messageType === "error" ? "error" : ""}`}
          >
            {messageType === "error" ? (
              <AlertCircle size={17} />
            ) : (
              <CheckCircle2 size={17} />
            )}
            <span>{message}</span>
            <button
              type="button"
              onClick={() => setMessage("")}
              aria-label="Dismiss message"
              style={{
                marginLeft: "auto",
                border: 0,
                background: "transparent",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <X size={15} />
            </button>
          </div>
        )}

    <section style={{ marginBottom: "36px" }}>
      <div className="courses-title-row">
        <div>
          <h2>Learning Statistics</h2>
          <p>Track your quiz progress and study performance.</p>
        </div>
        <span className="count-pill">YOUR PROGRESS</span>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon purple">
            <BrainCircuit size={22} />
          </div>
          <div>
            <div className="stat-number">
              {learningStats.totalAttempts}
            </div>
            <div className="stat-label">Quizzes completed</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon blue">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <div className="stat-number">
              {learningStats.averageScore}%
            </div>
            <div className="stat-label">Average quiz score</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon green">
            <FileQuestion size={22} />
          </div>
          <div>
            <div className="stat-number">
              {learningStats.totalQuestions}
            </div>
            <div className="stat-label">Questions attempted</div>
          </div>
        </div>
      </div>
    </section>

    <section className="create-panel" style={{ marginBottom: "36px" }}>
      <div className="section-heading">
        <div className="section-icon">
          <Sparkles size={22} />
        </div>
        <div>
          <h2>AI Learning Insights</h2>
          <p>Personalized feedback based on your quiz performance.</p>
        </div>
      </div>

      {insightsLoading ? (
        <div className="empty-documents">
          <LoaderCircle className="spin" size={22} />
          <p>Analyzing your learning progress...</p>
        </div>
      ) : learningInsights ? (
        <div style={{ lineHeight: 1.8, fontSize: "13px" }}>
          {learningInsights.message && <p>{formatInsight(learningInsights.message)}</p>}

          {learningInsights.strengths?.length > 0 && (
            <>
              <h3>Strengths</h3>
              <ul>
                {learningInsights.strengths.map((item, index) => (
                  <li key={`strength-${index}`}>{formatInsight(item)}</li>
                ))}
              </ul>
            </>
          )}

          {learningInsights.weaknesses?.length > 0 && (
            <>
              <h3>Areas to improve</h3>
              <ul>
                {learningInsights.weaknesses.map((item, index) => (
                  <li key={`weakness-${index}`}>{formatInsight(item)}</li>
                ))}
              </ul>
            </>
          )}

          {learningInsights.recommendations?.length > 0 && (
            <>
              <h3>Recommended next steps</h3>
              <ul>
                {learningInsights.recommendations.map((item, index) => (
                  <li key={`recommendation-${index}`}>{formatInsight(item)}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : (
        <div className="empty-documents">
          <BrainCircuit size={22} />
          <p>Complete a quiz to receive personalized learning insights.</p>
          <button
            className="primary-btn"
            type="button"
            onClick={loadLearningInsights}
            disabled={insightsLoading}
          >
            Generate Learning Insights
          </button>
        </div>
      )}
    </section>

    <section className="create-panel" style={{ marginBottom: "36px" }}>
      <div className="courses-title-row">
        <div>
          <h2>Quiz History</h2>
          <p>Review your previous quiz results and performance.</p>
        </div>
        <span className="count-pill">
          {quizHistory.length} {quizHistory.length === 1 ? "ATTEMPT" : "ATTEMPTS"}
        </span>
      </div>

      {historyLoading ? (
        <div className="empty-documents">
          <LoaderCircle className="spin" size={22} />
          <p>Loading your quiz history...</p>
        </div>
      ) : quizHistory.length === 0 ? (
        <div className="empty-documents">
          <FileQuestion size={24} />
          <p>No completed quizzes yet.</p>
          <p>Generate a quiz from one of your PDFs to get started.</p>
        </div>
      ) : (
        <div style={{ display: "grid", gap: "12px" }}>
          {quizHistory.map((attempt) => (
            <div
              key={attempt.id}
              style={{
                padding: "16px",
                border: "1px solid #e8e9f2",
                borderRadius: "12px",
                background: "#fcfcff",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong
                    style={{
                      display: "block",
                      fontSize: "14px",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {attempt.documentTitle || "Untitled PDF"}
                  </strong>
                  <p
                    style={{
                      margin: "5px 0",
                      color: "#777c91",
                      fontSize: "12px",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {attempt.courseTitle || "Untitled course"}
                  </p>
                  <small style={{ color: "#9699aa" }}>
                    {attempt.completedAt
                      ? new Date(attempt.completedAt).toLocaleString()
                      : "Completion date unavailable"}
                  </small>
                </div>

                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <strong
                    style={{
                      display: "block",
                      color:
                        Number(attempt.percentage) >= 70
                          ? "#21845e"
                          : Number(attempt.percentage) >= 40
                          ? "#b7791f"
                          : "#c2414b",
                      fontSize: "20px",
                    }}
                  >
                    {Number(attempt.percentage) || 0}%
                  </strong>
                  <span style={{ color: "#777c91", fontSize: "12px" }}>
                    {attempt.score}/{attempt.totalQuestions} correct
                  </span>
                </div>
              </div>

              <div
                style={{
                  height: "6px",
                  background: "#eeecf8",
                  borderRadius: "10px",
                  overflow: "hidden",
                  marginTop: "14px",
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, Math.max(0, Number(attempt.percentage) || 0))}%`,
                    height: "100%",
                    background:
                      Number(attempt.percentage) >= 70
                        ? "#35a779"
                        : Number(attempt.percentage) >= 40
                        ? "#e4a23b"
                        : "#df6666",
                    borderRadius: "10px",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>

        <section className="create-panel">
          <div className="section-heading">
            <div className="section-icon"><Plus size={22} /></div>
            <div>
              <h2>Create a new course</h2>
              <p>Keep every subject and its study material organized.</p>
            </div>
          </div>

          <form className="create-form" onSubmit={createCourse}>
            <input
              className="field"
              type="text"
              placeholder="e.g. Design and Analysis of Algorithms"
              value={courseTitle}
              onChange={(event) => setCourseTitle(event.target.value)}
              required
            />

            <input
              className="field"
              type="text"
              placeholder="Description (optional)"
              value={courseDescription}
              onChange={(event) => setCourseDescription(event.target.value)}
            />

            <button className="primary-btn" type="submit" disabled={creatingCourse}>
              {creatingCourse ? (
                <LoaderCircle className="spin" size={16} />
              ) : (
                <Plus size={16} />
              )}
              {creatingCourse ? "Creating..." : "Create course"}
            </button>
          </form>
        </section>

        <section>
          <div className="courses-title-row">
            <div>
              <h2>Your courses</h2>
              <p>Your subjects and lecture materials, all in one place.</p>
            </div>
            <span className="count-pill">
              {courses.length} {courses.length === 1 ? "COURSE" : "COURSES"}
            </span>
          </div>

          {courses.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon"><GraduationCap size={29} /></div>
              <h3>Your learning journey starts here</h3>
              <p>
                Create your first course above, then upload a lecture PDF
                to generate AI-powered study notes.
              </p>
            </div>
          ) : (
            <div className="course-grid">
              {courses.map((course) => {
                const courseId = course._id || course.id;
                const courseDocuments = documents[courseId] || [];

                return (
                  <article className="course-card" key={courseId}>
                    <div className="course-top">
                      <div className="course-symbol"><Layers3 size={23} /></div>
                      <button
                        className="icon-btn"
                        type="button"
                        title="Delete course"
                        aria-label={`Delete ${course.title}`}
                        onClick={() => deleteCourse(courseId)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <h3>{course.title}</h3>
                    <p className="course-description">
                      {course.description ||
                        "Your study materials and AI notes for this subject."}
                    </p>

                    <hr className="course-divider" />

                    <div className="documents-title">
                      <span><FileText size={16} /> Lecture PDFs</span>
                      <span className="mini-count">{courseDocuments.length} files</span>
                    </div>

                    <form
                      className="upload-box"
                      onSubmit={(event) => uploadPDF(event, courseId)}
                    >
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        required
                        onChange={(event) =>
                          setSelectedFiles((previous) => ({
                            ...previous,
                            [courseId]: event.target.files?.[0] || null,
                          }))
                        }
                      />

                      <button
                        className="upload-btn"
                        type="submit"
                        disabled={Boolean(uploading[courseId])}
                      >
                        {uploading[courseId] ? (
                          <LoaderCircle className="spin" size={15} />
                        ) : (
                          <Upload size={15} />
                        )}
                        {uploading[courseId] ? "Uploading PDF..." : "Upload lecture PDF"}
                      </button>
                    </form>

                    {courseDocuments.length === 0 ? (
                      <div className="empty-documents">
                        <FileQuestion size={22} />
                        <p>No lecture PDFs yet.</p>
                      </div>
                    ) : (
                      courseDocuments.map((document) => {
                        const documentId = document._id || document.id;
                        const itemKey = `${courseId}-${documentId}`;

                        return (
                          <div className="document-row" key={documentId}>
                            <div className="document-info">
                              <div className="pdf-icon"><FileText size={20} /></div>
                              <div className="document-name">
                                <strong>{document.title || document.originalName || "Untitled PDF"}</strong>
                                <small>PDF · {formatSize(document.size)}</small>
                              </div>
                            </div>

                            <div className="document-actions">
                              
<button
  className="ai-btn"
  type="button"
  onClick={() => openChat(courseId, document)}
>
  <MessageCircle size={14} />
  Ask AI
</button>
                              <button
                                className="ai-btn"
                                type="button"
                                disabled={Boolean(summarizing[itemKey])}
                                onClick={() => summarizePDF(courseId, document)}
                              >
                                {summarizing[itemKey] ? (
                                  <LoaderCircle className="spin" size={14} />
                                ) : (
                                  <Sparkles size={14} />
                                )}
                                {summarizing[itemKey]
                                  ? "Generating..."
                                  : summaries[itemKey]
                                    ? "View AI notes"
                                    : "Summarize PDF"}
                              </button>

                              <button
                                className="ai-btn"
                                type="button"
                                disabled={Boolean(quizLoading[itemKey])}
                                onClick={() => generateQuiz(courseId, document)}
                              >
                                {quizLoading[itemKey] ? (
                                  <LoaderCircle className="spin" size={14} />
                                ) : (
                                  <FileQuestion size={14} />
                                )}
                                {quizLoading[itemKey] ? "Creating quiz..." : "Generate Quiz"}
                              </button>

                              <button
                                className="ai-btn"
                                type="button"
                                disabled={Boolean(flashcardLoading[itemKey])}
                                onClick={() => generateFlashcards(courseId, document)}
                              >
                                {flashcardLoading[itemKey] ? (
                                  <LoaderCircle className="spin" size={14} />
                                ) : (
                                  <Layers3 size={14} />
                                )}
                                {flashcardLoading[itemKey] ? "Creating cards..." : "Flashcards"}
                              </button>

                              <button
                                className="delete-doc-btn"
                                type="button"
                                disabled={Boolean(deleting[itemKey])}
                                onClick={() => deletePDF(courseId, document)}
                              >
                                {deleting[itemKey] ? (
                                  <LoaderCircle className="spin" size={14} />
                                ) : (
                                  <Trash2 size={14} />
                                )}
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {activeQuiz && (
        <div className="summary-backdrop" onClick={closeQuiz}>
          <section
            className="summary-modal"
            role="dialog"
            aria-modal="true"
            aria-label="AI quiz"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="summary-header">
              <div className="summary-heading">
                <div className="section-icon"><BrainCircuit size={23} /></div>
                <div>
                  <h2>AI Practice Quiz</h2>
                  <p>{activeQuiz.title || "Test your understanding"}</p>
                </div>
              </div>
              <button className="icon-btn" type="button" onClick={closeQuiz} aria-label="Close quiz">
                <X size={18} />
              </button>
            </header>

            <div className="summary-body">
              <p>{activeQuiz.questions.length} questions · Select one answer for each.</p>

              {quizSubmitted && (
  <div className="summary-warning">
    <h3>Quiz Results</h3>
    <p>
      Score: {activeQuiz.result?.score ?? 0} /{" "}
      {activeQuiz.result?.totalQuestions ?? activeQuiz.questions.length}
    </p>
    <p>
      Percentage: {activeQuiz.result?.percentage ?? 0}%
    </p>
  </div>
)}

              {activeQuiz.questions.map((question, index) => (
                <div
                  key={question.id || index}
                  style={{ padding: "18px 0", borderBottom: "1px solid #e8e5f0" }}
                >
                  <h3 style={{ fontSize: "15px", lineHeight: 1.6 }}>
                    {index + 1}. {question.question}
                  </h3>

                  <div style={{ display: "grid", gap: "9px", marginTop: "12px" }}>
                    {(question.options || []).map((option, optionIndex) => {
                      const questionKey = question.id ?? `question-${index}`;
                      const isSelected = quizAnswers[questionKey] === option;
                      const isCorrect = option === question.correctAnswer;
                      let background = "#ffffff";
                      let borderColor = "#e4e0ed";

                      if (isSelected) {
                        background = "#f1edff";
                        borderColor = "#8065df";
                      }

                      if (quizSubmitted && isCorrect) {
                        background = "#e8f8ee";
                        borderColor = "#32a66a";
                      } else if (quizSubmitted && isSelected && !isCorrect) {
                        background = "#fff0f0";
                        borderColor = "#df6666";
                      }

                      return (
                        <button
                          key={`${index}-${optionIndex}`}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() =>
                            setQuizAnswers((previous) => ({
                              ...previous,
                              [questionKey]: option,
                            }))
                          }
                          style={{
                            padding: "12px 14px",
                            border: `1px solid ${borderColor}`,
                            borderRadius: "10px",
                            background,
                            textAlign: "left",
                            cursor: quizSubmitted ? "default" : "pointer",
                            color: "#29243b",
                            fontSize: "14px",
                          }}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>

                  {quizSubmitted && (
                    <div style={{ fontSize: "13px", lineHeight: 1.6, marginTop: "10px" }}>
                      <strong>
                        {quizAnswers[question.id ?? `question-${index}`] === question.correctAnswer
                          ? "Correct!"
                          : `Correct answer: ${question.correctAnswer}`}
                      </strong>
                      {question.explanation ? ` ${question.explanation}` : ""}
                    </div>
                  )}
                </div>
              ))}

              {!quizSubmitted ? (
  <button
    className="primary-btn"
    type="button"
    disabled={
      quizSubmitting ||
      quizSubmitted ||
      activeQuiz.questions.some(
        (question, index) => !quizAnswers[question.id ?? `question-${index}`]
      )
    }
    onClick={submitQuizAnswers}
    style={{ marginTop: "18px" }}
  >
    {quizSubmitting ? "Saving Result..." : "Check Answers"}
  </button>
) : (
  <button
    className="primary-btn"
    type="button"
    onClick={closeQuiz}
    style={{ marginTop: "18px" }}
  >
    Finish Quiz
  </button>
)}
            </div>
          </section>
        </div>
      )}

      {activeFlashcards && (
        <div className="summary-backdrop" onClick={closeFlashcards}>
          <section
            className="summary-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Flashcard study session"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="summary-header">
              <div className="summary-heading">
                <div className="section-icon"><Layers3 size={23} /></div>
                <div>
                  <h2>Study Flashcards</h2>
                  <p>{activeFlashcards.title}</p>
                </div>
              </div>
              <button
                className="icon-btn"
                type="button"
                onClick={closeFlashcards}
                aria-label="Close flashcards"
              >
                <X size={18} />
              </button>
            </header>

            <div className="summary-body">
              {(() => {
                const card = activeFlashcards.flashcards[flashcardIndex];

                if (!card) return <p>No flashcard is available.</p>;

                return (
                  <>
                    <div className="flashcard-meta">
                      <span
                        className={`difficulty-badge difficulty-${(
                          card.difficulty || "Easy"
                        ).toLowerCase()}`}
                      >
                        {card.difficulty || "Easy"}
                      </span>

                      <span className="flashcard-type">
                        {card.type === "fill-in-the-blank"
                          ? "Fill in the blank"
                          : "Study card"}
                      </span>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: "12px",
                        color: "#777c91",
                        fontSize: "13px",
                        marginBottom: "12px",
                      }}
                    >
                      <span>
                        Card {flashcardIndex + 1} of {activeFlashcards.flashcards.length}
                      </span>
                      <span>
                        {Math.round(
                          ((flashcardIndex + 1) /
                            activeFlashcards.flashcards.length) *
                            100
                        )}
                        % progress
                      </span>
                    </div>

                    <div
                      style={{
                        height: "6px",
                        borderRadius: "10px",
                        background: "#eeecf8",
                        overflow: "hidden",
                        marginBottom: "24px",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${
                            ((flashcardIndex + 1) /
                              activeFlashcards.flashcards.length) *
                            100
                          }%`,
                          background: "linear-gradient(90deg,#7066e9,#554bc8)",
                          transition: "width .2s ease",
                        }}
                      />
                    </div>

                    <div
                      style={{
                        minHeight: "240px",
                        padding: "28px 22px",
                        border: "1px solid #e5e1ff",
                        borderRadius: "18px",
                        background: "linear-gradient(145deg,#faf9ff,#ffffff)",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "center",
                        textAlign: "center",
                      }}
                    >
                      <p
                        style={{
                          color: "#7066e9",
                          fontSize: "11px",
                          fontWeight: 800,
                          letterSpacing: "1.5px",
                          textTransform: "uppercase",
                        }}
                      >
                        {showFlashcardAnswer ? "ANSWER" : "QUESTION"}
                      </p>

                      <h3
                        style={{
                          color: "#29243b",
                          fontSize: "19px",
                          lineHeight: 1.8,
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {showFlashcardAnswer ? card.answer : card.question}
                      </h3>

                      {showFlashcardAnswer && (
                        <div style={{ marginTop: "14px" }}>
                          {card.explanation && (
                            <p
                              style={{
                                color: "#777c91",
                                fontSize: "13px",
                                lineHeight: 1.8,
                              }}
                            >
                              Explanation: {card.explanation}
                            </p>
                          )}

                          {card.sourceText && (
                            <div className="flashcard-source">
                              <strong>From your PDF</strong>
                              <p>{card.sourceText}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {!showFlashcardAnswer ? (
                      <button
                        className="primary-btn"
                        type="button"
                        onClick={() => setShowFlashcardAnswer(true)}
                        style={{ width: "100%", marginTop: "18px", padding: "14px" }}
                      >
                        Show Answer
                      </button>
                    ) : (
                      <button
                        className="secondary-btn"
                        type="button"
                        onClick={() => setShowFlashcardAnswer(false)}
                        style={{ width: "100%", marginTop: "18px", padding: "14px" }}
                      >
                        Hide Answer
                      </button>
                    )}

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: "12px",
                        marginTop: "16px",
                      }}
                    >
                      <button
                        className="secondary-btn"
                        type="button"
                        disabled={flashcardIndex === 0}
                        onClick={() => moveFlashcard(-1)}
                      >
                        Previous
                      </button>

                      {flashcardIndex < activeFlashcards.flashcards.length - 1 ? (
                        <button
                          className="primary-btn"
                          type="button"
                          onClick={() => moveFlashcard(1)}
                        >
                          Next Card
                        </button>
                      ) : (
                        <button
                          className="primary-btn"
                          type="button"
                          onClick={closeFlashcards}
                        >
                          Finish Session
                        </button>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          </section>
        </div>
      )}

      {currentSummary && (
        <div className="summary-backdrop" onClick={closeSummary}>
          <section
            className="summary-modal"
            role="dialog"
            aria-modal="true"
            aria-label="AI-generated study notes"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="summary-header">
              <div className="summary-heading">
                <div className="section-icon"><BrainCircuit size={23} /></div>
                <div>
                  <h2>AI study notes</h2>
                  <p>{currentSummary.title || "Summary of your lecture PDF"}</p>
                </div>
              </div>
              <button
                className="icon-btn"
                type="button"
                onClick={closeSummary}
                aria-label="Close study notes"
              >
                <X size={18} />
              </button>
            </header>

            <div className="summary-body">
              {currentSummary.truncated && (
                <div className="summary-warning">
                  Only the first 100,000 characters of the extracted PDF were
                  processed. The summary may not cover the entire document.
                </div>
              )}

              <pre style={{ margin: 0, whiteSpace: "pre-wrap" }}>
                {currentSummary.summary}
              </pre>
            </div>
          </section>
        </div>
      )}
       {activeChat && (
        <div
          className="summary-backdrop"
          onClick={closeChat}
        >
          <section
            className="chat-modal"
            role="dialog"
            aria-modal="true"
            aria-label="AI Study Assistant"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="summary-header">
              <div className="summary-heading">
                <div className="section-icon">
                  <BrainCircuit size={23} />
                </div>
                <div>
                  <h2>AI Study Assistant</h2>
                  <p>{activeChat.title}</p>
                </div>
              </div>

              <button
                className="icon-btn"
                type="button"
                onClick={closeChat}
                aria-label="Close chat"
              >
                <X size={18} />
              </button>
            </header>

            <div className="chat-messages" aria-live="polite">
              {chatMessages.map((item, index) => (
                <div
                  className={`chat-message ${item.role}`}
                  key={`${index}-${item.role}`}
                >
                  {item.content}
                </div>
              ))}

              {chatLoading && (
                <div className="chat-message assistant">
                  <LoaderCircle
                    className="spin"
                    size={15}
                    style={{
                      verticalAlign: "middle",
                      marginRight: "8px",
                    }}
                  />
                  Thinking about your question...
                </div>
              )}
            </div>

            <form
              className="chat-form"
              onSubmit={sendChatMessage}
            >
              <textarea
                className="chat-input"
                rows={2}
                placeholder="Ask a question about your PDF..."
                value={chatInput}
                onChange={(event) =>
                  setChatInput(event.target.value)
                }
                disabled={chatLoading}
                aria-label="Your question"
              />

              <button
                className="primary-btn chat-send"
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label="Send message"
              >
                {chatLoading ? (
                  <LoaderCircle
                    className="spin"
                    size={17}
                  />
                ) : (
                  <MessageCircle size={17} />
                )}
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
function formatInsight(item) {
  if (item === null || item === undefined) return "";

  if (typeof item === "string" || typeof item === "number") {
    return String(item).trim();
  }

  if (Array.isArray(item)) {
    return item.map(formatInsight).filter(Boolean).join(" ");
  }

  if (typeof item === "object") {
    const preferredKeys = [
      "title", "description", "text", "recommendation", "content",
      "message", "name", "topic", "reason", "action", "nextStep",
      "next_step", "suggestion", "details",
    ];

    const parts = preferredKeys
      .filter((key) => item[key] !== undefined && item[key] !== null)
      .map((key) => formatInsight(item[key]))
      .filter(Boolean);

    if (parts.length) return [...new Set(parts)].join(": ");

    const values = Object.values(item).map(formatInsight).filter(Boolean);
    return [...new Set(values)].join(": ");
  }

  return "";
}

export default Dashboard; 