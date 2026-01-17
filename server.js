import express from 'express';
import axios from 'axios';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors({ origin: 'http://localhost:5173' })); // Или '*' для всех
app.use(express.json());

const RESULT = "{\n  \"overallScore\": 95,\n  \"skills\": [\n    { \"name\": \"React\", \"percentage\": 95, \"comment\": \"Extensive experience and demonstrable optimization results\" },\n    { \"name\": \"Typescript\", \"percentage\": 90, \"comment\": \"Significant practical experience and mastery in real projects\" },\n    { \"name\": \"Redux\", \"percentage\": 85, \"comment\": \"Strong experience and knowledge indicated through use in several projects\" },\n    { \"name\": \"Effector\", \"percentage\": 75, \"comment\": \"Hands-on experience in a major project\" },\n    { \"name\": \"Team Leadership\", \"percentage\": 80, \"comment\": \"2+ years of experience leading cross-functional teams\" },\n    { \"name\": \"Angular\", \"percentage\": 60, \"comment\": \"Although not demonstrated, Angular skill is mentioned.\" }\n  ],\n  \"experience\": { \"years\": 8, \"comment\": \"Multiple professional roles, heavily focused on frontend development\" },\n  \"strengths\": [\n    \"Strong experience with multiple frontend technologies\",\n    \"Proven track record in performance optimization and application scalability\",\n    \"Experience in team leadership and establishing development processes\",\n    \"Exposure to different sectors and types of development work\"\n  ],\n  \"weaknesses\": [\n    \"Not much evidence of backend experience\",\n    \"No mention of skills outside web development\"\n  ],\n  \"recommendations\": [\n    \"Consider further developing backend skills to become a full-stack developer\",\n    \"Incorporate examples of work outside the web development sphere, if any\",\n    \"Consider showcasing experience with databases and other crucial components of application development\"\n  ]\n}"

const CV_RESUME_ANALYZE_PROMPT = `Ты анализатор резюме. Верни ответ СТРОГО в формате JSON без лишнего текста. Структура:
  {
    "overallScore": число от 0 до 100,
    "skills": массив объектов [{ "name": "Навык", "percentage": число от 0 до 100, "comment": "Комментарий" }],
    "experience": { "years": число, "comment": "Комментарий об опыте" },
    "strengths": массив строк,
    "weaknesses": массив строк,
    "recommendations": массив строк
  }
  Анализируй резюме на основе текста. Придумай реалистичные проценты для навыков.`



app.post('/api/analyze', async (req, res) => {
  const { text, provider } = req.body;
  if (!text) return res.status(400).json({ error: 'Text is empty' });

  const systemPrompt = CV_RESUME_ANALYZE_PROMPT;

  const textToAnalyze = text.slice(0, 4000);
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `Анализируй это резюме: ${textToAnalyze}` }
  ];

  let apiUrl, headers, payload;
  try {
    switch (provider) {
      case 'xai':
        apiUrl = 'https://api.x.ai/v1/responses'; // Актуальный endpoint
        headers = { Authorization: `Bearer ${process.env.XAI_KEY}` };
        payload = { input: messages, model: 'grok-4' }; // Актуальный формат
        break;
      case 'openai':
        apiUrl = 'https://api.openai.com/v1/chat/completions';
        headers = { Authorization: `Bearer ${process.env.OPENAI_KEY}` };
        payload = { messages, model: 'gpt-4o' };
        break;
      case 'openrouter':
        apiUrl = 'https://openrouter.ai/api/v1/chat/completions';
        headers = {
          Authorization: `Bearer ${process.env.OPENROUTER_KEY}`,
          'Content-Type': 'application/json',
        };
        payload = {
          messages,
          model: 'openai/gpt-4' // Или любая, e.g., 'openai/gpt-4o', 'anthropic/claude-3-opus'. Список в docs.
        };
        break;
      default:
        return res.status(400).json({ error: 'Unknown provider' });
    }

    const response = await axios.post(apiUrl, payload, { headers, timeout: 30000 });
    if (response.data.error) {
      return res.status(502).json({ error: response.data.error.message || 'API error' });
    }

    const content = response.data.choices?.[0]?.message?.content;
    if (!content) {
      return res.status(500).json({ error: 'No content in response' });
    }

    res.json({ analysis: content });
  } catch (err) {
    console.error('Error:', err.response?.data || err.message); // Лог ошибки
    res.status(500).json({ error: err.message });
  }
});

app.listen(3001, () => console.log('Server running on port 3001'));