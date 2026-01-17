const express = require('express');
const axios = require('axios');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const dotenv = require('dotenv');
const fs = require('fs'); // Для certs в Gigachat
const https = require('https'); // Для custom agent

dotenv.config();

const app = express();
app.use(cors({ origin: 'http://localhost:5173' })); // Или '*' для всех
app.use(express.json());

app.post('/api/analyze', async (req, res) => {
  const { text, provider } = req.body;
  if (!text) return res.status(400).json({ error: 'Text is empty' });

  const systemPrompt = `Ты анализатор резюме. Верни ответ СТРОГО в формате JSON без лишнего текста. Структура:
  {
    "overallScore": число от 0 до 100,
    "skills": массив объектов [{ "name": "Навык", "percentage": число от 0 до 100, "comment": "Комментарий" }],
    "experience": { "years": число, "comment": "Комментарий об опыте" },
    "strengths": массив строк,
    "weaknesses": массив строк,
    "recommendations": массив строк
  }
  Анализируй резюме на основе текста. Придумай реалистичные проценты для навыков.`;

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
      case 'gigachat':
        const token = await getGigachatToken();
        apiUrl = 'https://gigachat.devices.sberbank.ru/api/v1/chat/completions';
        headers = { Authorization: `Bearer ${token}` };
        payload = { messages, model: 'GigaChat:latest' };
        break;
      // Добавь case для 'yandex' аналогично (getYandexToken и т.д.)
      default:
        return res.status(400).json({ error: 'Unknown provider' });
    }

    const response = await axios.post(apiUrl, payload, { headers, timeout: 30000 });
    console.log('Full API response:', response.data); // Лог для дебага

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

async function getGigachatToken() {
  const rqUID = uuidv4();
  const payload = 'scope=GIGACHAT_API_PERS'; // Или GIGACHAT_API_B2B

  // Certs для TLS (скачай и укажи пути)
  const rootCA = fs.readFileSync('certs/russian_trusted_root_ca_pem.crt');
  const subCA = fs.readFileSync('certs/russian_trusted_sub_ca_pem.crt');
  const agent = new https.Agent({ ca: [rootCA, subCA] }); // Custom CA

  const response = await axios.post(
    'https://ngw.devices.sberbank.ru:9443/api/v2/oauth',
    payload,
    {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
        'Authorization': `Basic ${Buffer.from(`${process.env.GIGACHAT_CLIENT_ID}:${process.env.GIGACHAT_CLIENT_SECRET}`).toString('base64')}`,
        'RqUID': rqUID,
      },
      httpsAgent: agent, // Custom agent для certs
    }
  );

  if (response.status !== 200) {
    throw new Error(`Gigachat auth failed: ${response.status} - ${JSON.stringify(response.data)}`);
  }

  return response.data.access_token;
}

// Для Yandex добавь async getYandexToken() аналогично

app.listen(3001, () => console.log('Server running on port 3001'));