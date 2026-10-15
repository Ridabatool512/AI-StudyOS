import axios from "axios";
import { useState } from "react";

function Home() {
  const [message, setMessage] = useState("");

  const testBackend = async () => {
    try {
      const response = await axios.get("http://localhost:5000/api/test");
      setMessage(response.data.message);
    } catch (error) {
      setMessage("Backend connection failed");
    }
  };

  return (
    <div>
      <h1>AI StudyOS</h1>

      <p>Your AI-powered study assistant.</p>

      <button onClick={testBackend}>
        Test Backend
      </button>

      <p>{message}</p>

      <a href="/login">Login</a>
      <br />
      <a href="/register">Create Account</a>
    </div>
  );
}

export default Home;