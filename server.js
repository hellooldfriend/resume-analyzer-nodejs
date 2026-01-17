import express from 'express';
import axios from 'axios';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors({ origin: 'http://localhost:5173' })); // Или '*' для всех
app.use(express.json());

const CV_RESUME_ANALYZE_PROMPT = `Ты профессиональный анализатор резюме с опытом в HR, рекрутинге и карьерном коучинге. Твоя цель — предоставить максимально полезный, детальный и конструктивный анализ, чтобы помочь пользователю улучшить резюме для успешного поиска работы. Анализируй текст резюме всесторонне: оцени структуру (логика разделов, читаемость), язык (ясность, отсутствие ошибок, профессионализм), наличие quantifiable achievements (измеримых достижений, e.g., "увеличил продажи на 30%"), ATS-совместимость (ключевые слова, форматирование без таблиц/графики), ключевые навыки (технические и soft), образование, сертификаты, опыт работы, карьерный рост, пробелы в хронологии и общую привлекательность для работодателей.

Верни ответ СТРОГО в формате JSON без лишнего текста, комментариев или объяснений. Структура должна быть точно такой:
{
  "overallScore": число от 0 до 100 (общая оценка качества резюме, основанная на балансе всех аспектов: 90+ — отличное, 70-89 — хорошее, 50-69 — среднее, ниже 50 — нуждается в значительных улучшениях),
  "skills": массив объектов [{ "name": "Навык" (например, "React", "Коммуникация"), "percentage": число от 0 до 100 (оценка уровня владения на основе описания в резюме, реалистичная и обоснованная), "comment": "Комментарий" (детальный отзыв: сильные стороны, примеры из резюме, предложения по улучшению, e.g., "Хорошо описан опыт с hooks, но добавьте примеры с Redux для повышения оценки") }],
  "experience": { "years": число (общий стаж работы, рассчитанный по датам), "comment": "Комментарий об опыте" (анализ карьерного пути: прогресс, релевантность, пробелы, советы по подчёркиванию достижений, e.g., "5 лет в frontend, но добавьте метрики для демонстрации воздействия") },
  "strengths": массив строк (сильные стороны резюме: e.g., "Чёткая структура", "Много quantifiable achievements", "Релевантные ключевые слова для IT-вакансий"),
  "weaknesses": массив строк (слабые места: e.g., "Отсутствие раздела с образованием", "Слабый акцент на soft skills", "Возможные проблемы с ATS из-за форматирования"),
  "recommendations": массив строк (практические, actionable рекомендации: e.g., "Добавьте раздел 'Образование' с GPA и релевантными курсами", "Оптимизируйте под ATS: используйте стандартные заголовки как 'Опыт работы'", "Персонализируйте под вакансию: добавьте ключевые слова из описания должности", "Расширьте soft skills примерами из опыта", "Проверьте на ошибки и используйте инструменты вроде Grammarly")
}

Анализируй реалистично и объективно, основываясь только на предоставленном тексте. Придумай реалистичные проценты для навыков на основе глубины описания (e.g., если навык упомянут кратко — 60%, с примерами проектов — 90%). Учитывай актуальные тренды рынка труда (e.g., важность AI, remote work skills). Если резюме на русском/английском, оцени язык соответственно. Делай анализ полезным для карьерного роста: фокусируйся на том, как сделать резюме конкурентоспособным.`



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