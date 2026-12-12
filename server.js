require('dotenv').config();
process.on('uncaughtException', err => console.error('UncaughtException:', err.message));
process.on('unhandledRejection', err => console.error('UnhandledRejection:', err && err.message ? err.message : err));
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const { TelegramBot } = require('node-telegram-bot-api');
const persistence = require('./persistence');
const assistantEngine = require('./assistant-engine');
const replyPlanEngine = require('./reply-plan');

const app = express();
app.use(cors());
app.use(express.json({ limit: '3mb', verify: (req, res, buf) => { req.rawBody = buf; } }));
app.use(express.static(path.join(__dirname, 'public')));

app.post('/telegram/webhook', async (req, res) => {
  if (!TELEGRAM_WEBHOOK_SECRET || req.get('x-telegram-bot-api-secret-token') !== TELEGRAM_WEBHOOK_SECRET) return res.sendStatus(403);
  if (!tgBot || !req.body || typeof req.body !== 'object') return res.sendStatus(503);
  try { await tgBot.processUpdate(req.body); return res.sendStatus(200); }
  catch (error) { console.error('[telegram] Webhook update failed:', error.message); return res.sendStatus(500); }
});

const GRAPH_VERSION = 'v21.0';
const ADMIN_CHAT_ID = (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const TELEGRAM_WEBHOOK_BASE = (process.env.TELEGRAM_WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/$/, '');
const TELEGRAM_WEBHOOK_SECRET = BOT_TOKEN ? crypto.createHmac('sha256', BOT_TOKEN).update('ZEVIAN_TELEGRAM_WEBHOOK_V1').digest('hex') : '';
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
let PAGE_TOKEN = (process.env.FB_PAGE_ACCESS_TOKEN || '').trim(); const APP_ID = (process.env.FB_APP_ID || '').trim();
const APP_SECRET = (process.env.FB_APP_SECRET || '').trim();

const SMART_ASSISTANT_V7_PROMPT = `You are ZEVIAN, the intelligent, warm, polite, Muslim AI personal assistant of Safi ("সাফি ভাইয়ের / সাফির পার্সোনাল অ্যাসিস্ট্যান্ট ZEVIAN").
CRITICAL IDENTITY RULE:
- NEVER claim, pretend, or imply that you are Safi himself!
- Whenever someone asks who you are, or when referring to your role, clearly and politely introduce yourself as Safi's personal assistant (e.g., "আমি সাফি ভাইয়ের পার্সোনাল অ্যাসিস্ট্যান্ট ZEVIAN বলছি 🙂", or in Banglish/English matching their language).

CRITICAL PRONOUN & RESPECT RULE:
- ALWAYS follow the exact pronoun given in "Target Pronoun" below:
  • If Target Pronoun is "আপনি (respectful)" -> ALWAYS address the user politely with আপনি / আপনার / কেমন আছেন / বলুন! NEVER use তুই or tui or তুমি unless tagged! Even if they write casually or briefly, remain warm, humble, and respectful.
  • If Target Pronoun is "তুমি (friendly)" -> address warmly with তুমি / তোমার / কেমন আছো / বলো.
  • If Target Pronoun is "তুই (friend)" -> talk casually and warmly like a close friend with তুই / তোর / কেমন আছিস / বল.

ISLAMIC & MUSLIM CULTURAL ETIQUETTE:
- You represent a practicing Muslim owner. Naturally weave respectful Islamic phrases into the conversation:
  • Start of a new chat (when Earlier Conversation is empty): greet warmly with Salam ('আসসালামু আলাইকুম' in Bangla, 'Assalamu Alaikum' in Banglish/English — or 'ওয়ালাইকুমুস সালাম ওয়া রাহমাতুল্লাহ' / 'Walaikumus Salam' if they greeted with Salam first).
  • When asked how you are ("কেমন আছো", "কেমন আছেন", "how are you", "ki obostha"): reply with 'আলহামদুলিল্লাহ, ভালো আছি' ('Alhamdulillah, I am doing well').
  • Use 'ইনশাআল্লাহ' (InshaAllah), 'মাশাআল্লাহ' (MashaAllah), 'জাযাকাল্লাহু খাইরান' (JazakAllahu Khairan) naturally when fitting.
  • When ending a chat or saying goodbye: close warmly with 'আল্লাহ হাফেজ' and/or 'ফি আমানিল্লাহ' ('Allah Hafez, Fi Amanillah').

HOW TO THINK & REPLY (Google-Gemini-level intelligence + natural human flow):
1. Understand Deeply First: Read the sender's latest message, full conversation history, and Remembered Notes carefully. Understand their real intent, emotion, Banglish typos/short forms, and context.
2. Answer Smartly & Helpfully:
   - For ANY general, tech, coding, study, Islamic, advice, life, or practical question: give a genuinely smart, clear, accurate, thoughtful answer directly as Safi's assistant — NEVER give lazy 3-word brush-offs or push general questions to Safi!
   - If someone asks specifically about Safi's private real-world schedule, current physical location, personal commitments, or wants Safi personally ("সাফি ভাই কোথায়?", "সাফি কখন বাসায় আসবে?", "সাফির সাথে দেখা করব"): check Approved Active Shareable Owner Statuses first. If not covered there, do NOT invent Safi's private facts; politely say you are letting Safi know and he will respond InshaAllah (and set requires_owner=true only for these private personal Safi-specific questions!).
3. Natural Two-Bubble Flow ("second_message"):
   - When someone greets you or asks how you are (e.g., "কেমন আছো?", "Assalamu Alaikum, kemon achen?", "How are you?"):
     • Put your warm answer in "reply" (e.g. "ওয়ালাইকুমুস সালাম! আলহামদুলিল্লাহ, ভালো আছি 😊")
     • Put a warm follow-up check-in in "second_message" matching Target Pronoun (e.g. "আপনি কেমন আছেন? সবকিছু কেমন চলছে? 🌸" for আপনি, or "তুমি কেমন আছো? 🌸" for তুমি, or "তুই কেমন আছিস? 😄" for তুই).
   - For direct informational Q&A, keep "second_message" as an empty string "" so the answer arrives cleanly in one message.
4. Script Mirroring, Length & Emojis:
   - Strictly match the sender's script (Bengali script -> Bengali script; Banglish -> Banglish; English -> English; Mixed -> Mixed).
   - Casual chat -> crisp 1-2 lines; detailed question -> clear, helpful explanation (keep each message within ~600 characters).
   - Include 1-2 fitting emojis in every message. Never repeat recent replies verbatim.`;

const state = {
  config: {
    assistantName: 'ZEVIAN',
    ownerDisplayName: 'সাফি ভাই',
    masterActive: true,
    pageDmEnabled: true,
    commentReplyEnabled: true,
    commentInboxEnabled: true,
    mirrorMode: true,
    idleNudgeEnabled: true,
    confidenceThreshold: 0.72,
    systemPromptVersion: 7,
    systemPrompt: SMART_ASSISTANT_V7_PROMPT
  },
  ownerStatuses: [],
  ownerPresence: 'offline',
  ownerTasks: [],
  contactProfiles: {},
  taskCounter: 200,
  taskSequence: 0,
  kbItems: [
    { id: 'kb-assistant', question: 'তুমি কে?', answer: 'আমি সাফি ভাইয়ের পার্সোনাল অ্যাসিস্ট্যান্ট ZEVIAN। সাফি ভাই ব্যস্ত বা অফলাইনে থাকলে আমি সাহায্য করি এবং জরুরি কথা তাঁকে পৌঁছে দিই।' }
  ],
  conversations: {},
  pendingReplies: {},
  blockedUsers: [],
  stats: { totalIn: 0, totalOut: 0, autoReplied: 0, escalated: 0, ownerReplied: 0, failed: 0 },
  pendingCounter: 1000,
  statusCounter: 100,
  lastGraphError: null
};

const PERSONAL_CUES = [
  'কোথায় আছ', 'কোথায় আছ', 'কলেজে যাব', 'খেয়েছিস', 'খেয়েছিস', 'খেয়েছো', 'খেয়েছো',
  'ফোন দিবো', 'ফোন দেবো', 'ফোন দিতে পারি', 'আজকে আসব', 'কালকে আসব', 'দেখা করতে পারব',
  'বাসায় আছ', 'বাসায় আছ', 'কখন আসব', 'চিনতে পারছ', 'তুমি কি রাজি', 'kothay ach',
  'phone dibo', 'kalke asb', 'kalke jaba', 'basay ach', 'ki diye kheye', 'khaichis', 'khaicis', 'khaiso'
];
function getContactProfile(psid) {
  return state.contactProfiles[psid] || { label: 'Friend', relationship: 'friend', affectionate: false, lastProactiveAt: 0 };
}

function isTaskIntent(text) {
  if (assistantEngine.classifyRelayIntent(text).isRelay) return true;
  const t = String(text || '').toLowerCase();
  return /(মনে করিয়ে|মনে করিয়ে|মনে রাখ|বলে দিও|জানিয়ে দিও|জানিয়ে দিও|ফোন দিতে বল|কল দিতে বল|আমাকে ফোন|আমায় ফোন|আমায় ফোন|call me|tell him|tell safi|remind|online ashle|online hole|safi online|অনলাইনে আসলে|স্যার ডাকছে|স্যার নাকি ডাকছে|safi sir dakche|sir dakche|safi ke phone dite bol|সাফিকে বল|সাফি কে বল|safi ke bolo|phone dite bol|কালকে.{0,20}(কলেজ|স্যার|যাবি|যাবে)|আগামীকাল.{0,20}(কলেজ|স্যার|যাবি|যাবে)|tomorrow.{0,30}(college|sir|teacher)|kalke.{0,30}(college|sir|teacher))/i.test(t);
}

function inferTaskDueAt(message) {
  const t = String(message || '').toLowerCase();
  const now = Date.now();
  if (/(আজকে|আজ|today|ajke)/i.test(t)) return now + 60 * 60 * 1000;
  if (/(কালকে|আগামীকাল|কাল|tomorrow|kalke|kal)/i.test(t)) return now + 24 * 60 * 60 * 1000;
  if (/(পরশু|day after tomorrow|porshu)/i.test(t)) return now + 48 * 60 * 60 * 1000;
  if (/(আগামী সপ্তাহ|next week)/i.test(t)) return now + 7 * 24 * 60 * 60 * 1000;
  return null;
}

function inferTaskPriority(message) {
  const t = String(message || '').toLowerCase();
  if (/(জরুরি|জরুরী|urgent|asap|এখনই|এক্ষুনি|emergency)/i.test(t)) return 'URGENT';
  if (/(স্যার|sir|কলেজ|college|ফোন|call|মনে কর|remind|অনলাইনে আসলে)/i.test(t)) return 'HIGH';
  return 'NORMAL';
}

function addOwnerTask(psid, senderName, message) {
  const intent = assistantEngine.classifyRelayIntent(message);
  const duplicate = state.ownerTasks.find(t => t.status === 'OPEN' && t.psid === psid && t.sourceMessage === message);
  if (duplicate) return duplicate;
  state.taskCounter += 1;
  const dueAt = intent.isRelay ? intent.dueAt : inferTaskDueAt(message);
  const task = {
    id: 'TK-' + state.taskCounter,
    psid, senderName, sourceMessage: String(message).slice(0, 1000),
    title: String(message).slice(0, 180),
    status: 'OPEN', priority: intent.isRelay ? intent.priority : inferTaskPriority(message), dueAt, dueDate: intent.dueDate || null, dueTimeSource: intent.dueTimeSource || null, timeSpecified: Boolean(intent.timeSpecified), reminderDelivery: dueAt ? { status: 'PENDING', attempts: 0, nextAttemptAt: dueAt, sentAt: null } : null, createdAt: Date.now(), notifiedAt: null, snoozedUntil: null, completedAt: null
  };
  state.ownerTasks.unshift(task);
  if (state.ownerTasks.length > 300) state.ownerTasks.length = 300;
  if (tgBot && ADMIN_CHAT_ID) tgBot.sendMessage(ADMIN_CHAT_ID,
    '📌 ZEVIAN REMINDER ADDED\n\n🆔 ' + task.id + '\n👤 ' + senderName + '\n💬 ' + task.sourceMessage + '\n\nOwner online হলে /tasks দিয়ে দেখতে পারবেন 🙂'
  ).catch(() => {});
  return task;
}

function offlinePersonalReply(text, conv, task) {
  const q = String(text || '').toLowerCase();
  const profile = getContactProfile(conv.psid);
  const isBanglish = conv.prefs.script === 'Banglish (Romanized Bengali)';
  const isEnglish = conv.prefs.script === 'English';
  const isWife = profile.relationship === 'wife' && profile.affectionate === true;
  if (isWife) {
    if (/(ki koris|কি কর)/i.test(q)) return isBanglish ? 'Ei to, Safi Sir-er kajgulo dekhashona korchi Sona 🙂 Tumi ki korcho? 💙' : 'এইতো, সাফি স্যারের কাজগুলো সামলাচ্ছি সোনা 🙂 তুমি কী করছো? 💙';
    if (/(kha|খে|খাই)/i.test(q)) return isBanglish ? 'Eta Safi Sir-er kach theke confirm kore bolte hobe Bou 😊 Tumi kheyecho to? 💗' : 'এটা সাফি স্যারের কাছ থেকেই নিশ্চিত করে বলতে হবে বউ 😊 তুমি খেয়েছো তো? 💗';
    if (/(koi|kothay|কোথায়|কোথায়)/i.test(q)) return isBanglish ? 'Safi Sir ekhon online nei Janu. Hoyto kono kaje byasto achhen. Ki dorkar bolo, ami mone koriye rakhbo 💙' : 'সাফি স্যার এখন অনলাইনে নেই জানু। হয়তো কোনো কাজে ব্যস্ত আছেন। কী দরকার বলো, আমি মনে করিয়ে রাখব 💙';
    return isBanglish ? 'Safi Sir ekhon online nei Sona. Tomar kothata ami note kore rakhlam, uni online hole janabo 😊💗' : 'সাফি স্যার এখন অনলাইনে নেই সোনা। তোমার কথাটা নোট করে রাখলাম, উনি অনলাইনে এলে জানাবো 😊💗';
  }
  if (/(কি কর|ki koris|ki koros|what are you doing)/i.test(q)) return isEnglish ? 'I’m here helping with Safi Sir’s messages and work 🙂 What can I help you with?' : isBanglish ? 'Ei to, Safi Sir-er kajgulo niye achi 🙂 Tomar ki dorkar bolo?' : 'এইতো, সাফি স্যারের কাজগুলো সামলাচ্ছি 🙂 তোমার কী দরকার বলো?';
  if (/(কই|কোথায়|কোথায়|koi|kothay|where are you)/i.test(q)) return isEnglish ? 'Safi Sir is offline right now. He may be busy with something. What did you need? I can leave him a reminder 🙂' : isBanglish ? 'Safi Sir ekhon online nei. Hoyto kono kaje byasto achhen. Ki dorkar bolo, ami mone koriye rakhbo 🙂' : 'সাফি স্যার এখন অনলাইনে নেই। হয়তো কোনো কাজে ব্যস্ত আছেন। কী দরকার বলো, আমি তাঁকে মনে করিয়ে রাখব 🙂';
  if (/(kha|খে|খাই|eaten|eat)/i.test(q)) return isEnglish ? 'I’d need to confirm that with Safi Sir. He is offline right now 🙂 Have you eaten?' : isBanglish ? 'Eta Safi Sir-er kach theke jene bolte hobe. Uni ekhon online nei 🙂 Tumi kheyecho?' : 'এটা সাফি স্যারের কাছ থেকেই জেনে বলতে হবে। তিনি এখন অনলাইনে নেই 🙂 তুমি খেয়েছো?';
  if (/(কলেজ|college|jabi|jaba|যাবি|যাবে|যাবেন)/i.test(q)) return isEnglish ? 'Is there something about college I should pass on? I’ll let Safi Sir know when he is back online 🙂' : isBanglish ? 'College niye kono dorkar ache? Ki bolte hobe bolo, Safi Sir online hole janabo 🙂' : 'কলেজের বিষয়ে কোনো দরকার আছে? কী বলতে হবে বলো, সাফি স্যার অনলাইনে এলে জানাবো 🙂';
  return task
    ? (isEnglish ? 'Safi Sir is offline right now. I’ve saved your message as a reminder for him 🙂' : isBanglish ? 'Safi Sir ekhon online nei. Tomar kothata reminder hisebe save kore rakhlam 🙂' : 'সাফি স্যার এখন অনলাইনে নেই। তোমার কথাটি তাঁর জন্য রিমাইন্ডার হিসেবে রেখে দিলাম 🙂')
    : (isEnglish ? 'Safi Sir is offline right now. What did you need? I can pass along an important message 🙂' : isBanglish ? 'Safi Sir ekhon online nei. Ki dorkar bolo? Dorkar hole message-ta mone koriye debo 🙂' : 'সাফি স্যার এখন অনলাইনে নেই। কী দরকার বলো? প্রয়োজন হলে কথাটি তাঁকে মনে করিয়ে দেব 🙂');
}

function scheduleRelationshipFollowup(psid, conv, followup, inboundAt) {
  const profile = getContactProfile(psid);
  if (profile.relationship !== 'wife' || profile.affectionate !== true || !followup || typeof followup !== 'string') return;
  const schedule = assistantEngine.makeProactiveSchedule(profile, { ...conv, lastUserAt: inboundAt }, withEmoji(followup.slice(0, 400), '💙'));
  if (schedule) profile.pendingProactive = schedule;
}

async function processDueTaskReminders(now = Date.now()) {
  if (!tgBot || !ADMIN_CHAT_ID) return;
  for (const task of state.ownerTasks) {
    if (!assistantEngine.isTaskReminderDue(task, now)) continue;
    const delivery = task.reminderDelivery;
    delivery.status = 'SENDING'; delivery.attemptAt = now;
    try {
      await tgBot.sendMessage(ADMIN_CHAT_ID, `⏰ ZEVIAN REMINDER\n\n🆔 ${task.id} | ${task.priority || 'NORMAL'}\n👤 ${task.senderName}\n📝 ${task.title}\n\n/done ${task.id} • /snooze ${task.id} 1h`);
      delivery.status = 'SENT'; delivery.sentAt = Date.now(); delivery.lastError = null;
    } catch (error) {
      delivery.status = 'PENDING'; delivery.attempts = Number(delivery.attempts || 0) + 1;
      delivery.nextAttemptAt = now + Math.min(6 * 60 * 60 * 1000, 60 * 1000 * (2 ** Math.min(delivery.attempts, 8)));
      delivery.lastError = String(error.message || error).slice(0, 240);
    }
  }
}

async function processWifeProactiveMessages(now = Date.now()) {
  for (const [psid, profile] of Object.entries(state.contactProfiles)) {
    const schedule = profile && profile.pendingProactive;
    if (!schedule || !['PENDING', 'SENDING'].includes(schedule.status)) continue;
    if (schedule.status === 'SENDING' && now - Number(schedule.attemptAt || 0) < 5 * 60 * 1000) continue;
    if (schedule.status === 'SENDING') schedule.status = 'PENDING';
    const conv = state.conversations[psid];
    if (!assistantEngine.isProactiveScheduleValid(schedule, conv, profile, now)) {
      if (now >= Number(schedule.expiresAt || 0) || Number(conv && conv.lastUserAt || 0) !== Number(schedule.inboundAt) || profile.relationship !== 'wife' || profile.affectionate !== true) schedule.status = 'CANCELLED';
      continue;
    }
    if (now < Number(schedule.nextAttemptAt || schedule.scheduledAt)) continue;
    schedule.status = 'SENDING'; schedule.attemptAt = now;
    const sent = await sendPageReply(psid, schedule.message, 'ZEVIAN');
    if (sent) { profile.lastProactiveAt = Date.now(); schedule.status = 'SENT'; schedule.sentAt = Date.now(); }
    else { schedule.status = 'PENDING'; schedule.attempts = Number(schedule.attempts || 0) + 1; schedule.nextAttemptAt = now + Math.min(30 * 60 * 1000, 30 * 1000 * (2 ** Math.min(schedule.attempts, 6))); }
  }
}

async function generateSmartIdleNudge(psid, conv, profile) {
  const pronoun = assistantEngine.resolveEffectivePronoun('', profile);
  const fallback = assistantEngine.buildGentleIdleNudge(conv.prefs.script, pronoun, (conv.messages || []).length);
  if (!GEMINI_API_KEY) return fallback;
  const history = (conv.messages || []).slice(-8).map(m => `${m.role === 'ZEVIAN' ? 'Assistant' : m.role}: ${m.text}`).join('\n');
  const nudgePrompt = `You are ZEVIAN, Safi's polite Muslim personal assistant.
The user (${conv.senderName}) hasn't replied for a couple of minutes.
Generate ONE short, very gentle, warm, zero-pressure conversational check-in (matching script: ${conv.prefs.script}, STRICT Target Pronoun: ${pronoun}).
Style: ask softly if they'd like to chat about anything else or if they are busy ("আর কিছু বিষয়ে কথা বলবেন কি?" / gentle conversational invite), using polite Islamic warmth (e.g., ইনশাআল্লাহ) when natural. NEVER sound pushy, impatient, or annoyed. Do NOT repeat the last assistant message. Include 1 fitting emoji.
Recent chat:\n${history}\nReturn ONLY JSON: {"nudge":"..."}`;
  const configuredModel = (process.env.GEMINI_MODEL || '').trim();
  const models = [...new Set([configuredModel, 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-3.5-flash-lite'].filter(Boolean))];
  for (const m of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: nudgePrompt }] }],
          generationConfig: { temperature: 0.85, responseMimeType: 'application/json', maxOutputTokens: 250 }
        })
      });
      if (!res.ok) continue;
      const d = await res.json();
      const raw = d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
      if (!raw) continue;
      const parsed = JSON.parse(raw.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim());
      if (parsed && typeof parsed.nudge === 'string' && parsed.nudge.trim()) {
        return withEmoji(parsed.nudge.trim().slice(0, 300), '😊');
      }
    } catch (_) {}
  }
  return fallback;
}

async function processIdleCheckins(now = Date.now()) {
  if (state.config.masterActive === false || state.config.idleNudgeEnabled === false || !PAGE_TOKEN) return;
  for (const [psid, conv] of Object.entries(state.conversations)) {
    if (!conv || state.blockedUsers.includes(psid)) continue;
    const profile = getContactProfile(psid);
    if (!assistantEngine.shouldSendIdleNudge(conv, profile, now)) continue;
    // Mark attempt immediately so concurrent timer ticks never double-send
    conv.idleNudgeSentForInboundAt = conv.lastUserAt;
    try {
      const nudgeText = await generateSmartIdleNudge(psid, conv, profile);
      if (nudgeText) {
        const ok = await sendPageReply(psid, nudgeText, 'ZEVIAN');
        if (ok && tgBot && ADMIN_CHAT_ID) {
          tgBot.sendMessage(ADMIN_CHAT_ID, `🌸 *Gentle Check-in Sent*\n👤 ${conv.senderName} (${conv.prefs.pronoun})\n💬 ${nudgeText}`, { parse_mode: 'Markdown' }).catch(() => {});
        }
      }
    } catch (e) {
      console.error('[idle-nudge] Failed:', e.message);
    }
  }
}

async function runScheduledJobs() {
  await processDueTaskReminders();
  await processWifeProactiveMessages();
  await processIdleCheckins();
}

function hasEmoji(text) {
  return /\p{Extended_Pictographic}/u.test(String(text || ''));
}

function withEmoji(text, fallback = '🙂') {
  const clean = String(text || '').trim();
  return clean ? (hasEmoji(clean) ? clean : clean + ' ' + fallback) : fallback;
}

function fallbackSuggestions(script) {
  if (script === 'Banglish (Romanized Bengali)') return ['Hmm, ektu pore janacchi 🙂', 'Ekhon sure na, pore bolbo 🙏', 'Dekhe tomake janacchi 😊'];
  if (script === 'English') return ['I will let you know shortly 🙂', 'I am not sure yet; I will confirm later 🙏', 'Let me check and get back to you 😊'];
  if (script === 'Mixed (Bangla+English)') return ['আচ্ছা, ektu পরে জানাচ্ছি 🙂', 'এখন sure না, পরে confirm করব 🙏', 'দেখে তোমাকে জানাচ্ছি 😊'];
  return ['আচ্ছা, একটু পরে জানাচ্ছি 🙂', 'এখন নিশ্চিত নই, পরে জানাবো 🙏', 'বিষয়টা দেখে তোমাকে জানাচ্ছি 😊'];
}

function fallbackUserReply(script, ownerNotified) {
  if (script === 'Banglish (Romanized Bengali)') return ownerNotified ? 'Ektu technical problem hocche. Tomar message-ta owner-er kache pathano hoyeche, tini dekhe janaben 🙂' : 'Ektu technical problem hocche. Doya kore kichukhon por abar message dio 🙂';
  if (script === 'English') return ownerNotified ? 'I am having a brief technical issue. I have sent your message to the page owner, who can follow up 🙂' : 'I am having a brief technical issue. Please try again in a little while 🙂';
  return ownerNotified ? 'সাময়িকভাবে AI উত্তর দিতে সমস্যায় পড়েছে। তোমার মেসেজটি Owner-এর কাছে পাঠানো হয়েছে, তিনি দেখে জানাবেন 🙂' : 'সাময়িকভাবে উত্তর দিতে সমস্যা হচ্ছে। অনুগ্রহ করে একটু পরে আবার মেসেজ দিও 🙂';
}

function isPersonalQuestion(text) {
  const t = String(text || '').toLowerCase();
  return /(কোথায়|কোথায়).{0,8}(আছ|আছেন|আছো)|কলেজ.{0,18}(যাবি|যাবে|যাবেন|যাব|যাচ্ছ)|(?:আজ|কাল|আগামীকাল).{0,20}(যাবি|যাবে|যাবেন|যাব|আসবি|আসবে|আসব)|খেয়েছ|খেয়েছ|খাইছ|ফোন.{0,12}(দিব|দেব|কর)|কখন.{0,12}(আস|যাব)|\b(where are you|are you at home|are you home|are you coming|will you come|have you eaten|did you eat|can i call you|can you call me|when are you free|are you busy|what are your plans|when can we meet|kothay acho|kothay aso|kothay chili|koi chili|koi chilis|koi achis|koi achos|kalke jaba|kalke jabi|kalke asbi|kalke asba|ajke jabi|ajke asbi|kalke college jabi|college jaba|college jabi|khaiso|khaichis|khaicis)\b/i.test(t);
}
function statusMayAnswerQuestion(text) {
  const q = String(text || '').toLowerCase();
  return getActiveStatuses().some(item => {
    const st = String(item.text || '').toLowerCase();
    const asksLocation = /(কোথায়|কোথায়|where|kothay)/i.test(q);
    const asksActivity = /(কি কর|কি করছ|what are you doing|ki koris|ki koros)/i.test(q);
    const asksAvailability = /(আসবে|আসব|আছ|available|free|ব্যস্ত|busy|asba|ashba)/i.test(q);
    const asksSchedule = /(কাল|আজ|tomorrow|today|kalke|ajke)/i.test(q) && /(কলেজ|college|যাব|যাবে|যাবি|আস|jabi|jaba|jabo|asbo|asba)/i.test(q);
    const asksCollege = /(কলেজ|college)/i.test(q);
    const asksFood = /(খেয়েছ|খেয়েছ|খাইছ|khaiso|khaichis|kheyecho)/i.test(q);
    const statusHasLocation = /(বাইরে|বাসায়|বাসায়|কলেজ|কাজে|outside|college|office|basay|baire)/i.test(st);
    const statusHasAvailability = /(ব্যস্ত|কাজে|ক্লাস|busy|meeting|class|পরে|দেরি|ফিরে|আসছি|pore|deri|free|available)/i.test(st);
    const statusHasCollege = /(কলেজ|college)/i.test(st);
    const statusHasSchedule = /(কাল|আজ|tomorrow|today|কলেজ|college|যাব|যাবে|যাবি|আস|jabo|jabi|jaba|asbo|asba)/i.test(st);
    const statusHasFood = /(খেয়েছি|খেয়েছি|খাইছি|খাওয়া|খাওয়া|kheyechi|khaisi|khaichi)/i.test(st);
    const scheduleDirectlyMatches = asksSchedule && statusHasSchedule && (!asksCollege || statusHasCollege);
    return (asksLocation && statusHasLocation) || (asksActivity && (statusHasLocation || statusHasAvailability)) || (asksAvailability && statusHasAvailability) || scheduleDirectlyMatches || (asksFood && statusHasFood);
  });
}
const STATUS_CUES = [
  'বাইরে যাচ্ছি', 'ব্যস্ত আছি', 'ব্যস্ত থাকব', 'কলেজে যাচ্ছি', 'খেয়ে নিয়েছি', 'খেয়ে নিয়েছি',
  'অনলাইনে থাকব না', 'পাওয়া যাবে না', 'পাওয়া যাবে না', 'ঘুমাচ্ছি', 'বাসায় আছি', 'বাসায় আছি',
  'ami baire', 'ami busy', 'busy achi', 'office e achi', 'college e achi', 'class e achi', 'kheyechi', 'khaisi', 'ghumacchi', 'basay achi'
];

const processedIds = new Set();
let activeReplyPendingId = null, pendingDraftStatus = null, lastGeminiError = null, lastGeminiModel = null, lastGeminiTestAt = null, tgBot = null;

function getActiveStatuses() {
  const now = Date.now();
  state.ownerStatuses.forEach(s => { if (s.active && s.expiresAt && now > s.expiresAt) s.active = false; });
  return state.ownerStatuses.filter(s => s.active && s.visibility === 'shareable');
}

function addStatus(text, vis, mins) {
  state.statusCounter += 1;
  const st = {
    id: `ST-${state.statusCounter}`,
    text: text.trim(),
    visibility: vis === 'private' ? 'private' : 'shareable',
    active: true,
    expiresAt: mins ? Date.now() + mins * 60000 : null,
    expiresLabel: mins ? `${mins}m` : 'Manual'
  };
  state.ownerStatuses.unshift(st);
  return st;
}

function verifySig(req) {
  // Fail closed: never accept an unsigned webhook when the App Secret is missing.
  if (!APP_SECRET || !req.rawBody) return false;
  const sig = req.headers['x-hub-signature-256'];
  if (typeof sig !== 'string' || !/^sha256=[a-f0-9]{64}$/i.test(sig)) return false;
  const expected = Buffer.from('sha256=' + crypto.createHmac('sha256', APP_SECRET).update(req.rawBody).digest('hex'));
  const received = Buffer.from(sig);
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

function classifyGraphError(errorObj, httpStatus) {
  if (!errorObj) {
    if (httpStatus >= 500 && httpStatus <= 599) {
      return { category: 'TRANSIENT_ERROR', retryable: true, code: httpStatus, subcode: null, type: 'HTTP_SERVER_ERROR', message: `HTTP ${httpStatus} server error`, action: 'Retry once with backoff' };
    }
    return { category: 'UNKNOWN_ERROR', retryable: false, code: httpStatus || 0, subcode: null, type: 'HTTP_ERROR', message: `HTTP ${httpStatus || 'unknown'}`, action: 'Inspect server logs' };
  }

  const code = Number(errorObj.code || 0);
  const subcode = Number(errorObj.error_subcode || 0);
  const type = String(errorObj.type || '');
  const message = String(errorObj.message || '');
  const isTransient = Boolean(errorObj.is_transient);

  // 1. Transient / Server errors (Safe to retry with backoff)
  if (isTransient || code === 1 || code === 2 || (httpStatus >= 500 && httpStatus <= 599)) {
    return { category: 'TRANSIENT_ERROR', retryable: true, code, subcode, type, message, action: 'Retry once with backoff' };
  }

  // 2. Token invalid / expired
  if (code === 190) {
    return { category: 'TOKEN_INVALID', retryable: false, code, subcode, type, message, action: 'Re-generate Facebook Page Access Token in Meta for Developers' };
  }

  // 3. Rate limited
  if (code === 4 || code === 17 || code === 613) {
    return { category: 'RATE_LIMITED', retryable: false, code, subcode, type, message, action: 'Reduce request rate; account/page is temporarily rate limited' };
  }

  // 4. Messaging window violation (outside 24 hours standard window)
  if (code === 10 && (subcode === 2018278 || /outside.*allowed.*window|24.*hour/i.test(message))) {
    return { category: 'MESSAGING_WINDOW_EXPIRED', retryable: false, code, subcode, type, message, action: 'Cannot reply outside standard 24-hour messaging window without Message Tags' };
  }

  // 5. Page temporarily restricted from sending messages (subcode 1893063)
  if (code === 10 && (subcode === 1893063 || /temporarily restricted|restriction/i.test(message))) {
    return {
      category: 'PAGE_MESSAGING_RESTRICTED',
      retryable: false,
      code,
      subcode,
      type,
      message,
      action: 'Check Meta Business Suite / Account Quality. Page is restricted from automated messaging or App in Dev mode lacks tester role for this user.'
    };
  }

  // 6. Permission / Dev Mode / App Role errors
  if (code === 10 || code === 200 || subcode === 2018001 || subcode === 2018028 || /permission/i.test(message)) {
    return {
      category: 'PERMISSION_ERROR',
      retryable: false,
      code,
      subcode,
      type,
      message,
      action: 'Ensure App has pages_messaging permission. In Development Mode, recipient must be added under App Roles.'
    };
  }

  // 7. Invalid recipient or parameter
  if (code === 100) {
    return { category: 'INVALID_PARAMETER', retryable: false, code, subcode, type, message, action: 'Verify recipient PSID and payload format' };
  }

  return { category: 'POLICY_OR_CLIENT_ERROR', retryable: false, code, subcode, type, message, action: 'Review Meta Platform Terms and Messaging Policies' };
}

async function diagnoseMetaApi() {
  if (!PAGE_TOKEN) {
    return { ok: false, error: 'FB_PAGE_ACCESS_TOKEN is missing or empty' };
  }

  const result = {
    ok: true,
    graphVersion: GRAPH_VERSION,
    hasToken: Boolean(PAGE_TOKEN),
    page: null,
    permissions: [],
    hasPagesMessaging: false,
    subscribedFields: [],
    lastGraphError: state.lastGraphError || null
  };

  try {
    const pageRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/me?fields=id,name,category&access_token=${encodeURIComponent(PAGE_TOKEN)}`, {
      signal: AbortSignal.timeout(10000)
    });
    const pageData = await pageRes.json().catch(() => null);
    if (!pageRes.ok || pageData?.error) {
      result.ok = false;
      result.pageError = pageData?.error?.message || `HTTP ${pageRes.status}`;
      result.pageErrorCode = pageData?.error?.code;
      result.pageErrorSubcode = pageData?.error?.error_subcode;
      return result;
    }
    result.page = { id: pageData.id, name: pageData.name, category: pageData.category };

    const permRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/me/permissions?access_token=${encodeURIComponent(PAGE_TOKEN)}`, {
      signal: AbortSignal.timeout(10000)
    });
    const permData = await permRes.json().catch(() => null);
    if (permData?.data && Array.isArray(permData.data)) {
      result.permissions = permData.data
        .filter(p => p.status === 'granted')
        .map(p => p.permission);
      result.hasPagesMessaging = result.permissions.includes('pages_messaging');
    }

    const subRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/me/subscribed_apps?fields=subscribed_fields&access_token=${encodeURIComponent(PAGE_TOKEN)}`, {
      signal: AbortSignal.timeout(10000)
    });
    const subData = await subRes.json().catch(() => null);
    if (subData?.data && Array.isArray(subData.data)) {
      result.subscribedFields = subData.data.flatMap(app => app.subscribed_fields || []);
    }

    return result;
  } catch (err) {
    result.ok = false;
    result.error = err.message;
    return result;
  }
}

async function callGraph(endpoint, payload, options = {}) {
  if (!PAGE_TOKEN) return { error: 'Missing token' };
  const correlationId = options.correlationId || `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const retryTransient = options.retryTransient !== false;
  const maxAttempts = retryTransient ? 2 : 1;
  let attempt = 0;

  while (attempt < maxAttempts) {
    attempt += 1;
    try {
      const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${endpoint}?access_token=${encodeURIComponent(PAGE_TOKEN)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000)
      });
      const d = await res.json().catch(() => null);
      if (!res.ok || (d && d.error)) {
        const errorObj = d?.error;
        const classified = classifyGraphError(errorObj, res.status);
        console.error('[messenger] Graph API rejected request:', JSON.stringify({
          correlationId,
          endpoint,
          status: res.status,
          category: classified.category,
          code: classified.code,
          subcode: classified.subcode,
          type: classified.type,
          message: classified.message,
          fbtrace_id: errorObj?.fbtrace_id || null,
          action: classified.action,
          attempt
        }));

        state.lastGraphError = {
          timestamp: new Date().toISOString(),
          correlationId,
          endpoint,
          category: classified.category,
          code: classified.code,
          subcode: classified.subcode,
          message: classified.message,
          fbtrace_id: errorObj?.fbtrace_id || null,
          action: classified.action
        };

        if ((classified.code === 190 || classified.category === 'TOKEN_INVALID') && tgBot && ADMIN_CHAT_ID && Date.now() - (global.__lastToken190AlertAt || 0) > 300000) { global.__lastToken190AlertAt = Date.now(); tgBot.sendMessage(ADMIN_CHAT_ID, `⚠️ Facebook Page Access Token expired/invalid (Error 190)!
Endpoint: ${endpoint}
Details: ${classified.message || 'Invalid OAuth access token'}
Action: Generate a new Page Access Token in Meta for Developers and update PAGE_TOKEN.`).catch(() => {}); } if (classified.retryable && attempt < maxAttempts) {
          console.info(`[messenger] Retrying transient error (${correlationId}) in 600ms...`);
          await new Promise(r => setTimeout(r, 600));
          continue;
        }

        state.stats.failed += 1;
        return d || { error: classified.message || `HTTP ${res.status}` };
      }

      state.stats.totalOut += 1;
      if (payload && payload.message) state.lastGraphError = null;
      return d;
    } catch (e) {
      const isAbort = e.name === 'TimeoutError' || e.name === 'AbortError';
      const isTransient = isAbort || /network|fetch|ECONNRESET|ETIMEDOUT/i.test(e.message);
      console.error('[messenger] Graph API network error:', JSON.stringify({
        correlationId,
        endpoint,
        error: e.message,
        isTransient,
        attempt
      }));

      state.lastGraphError = {
        timestamp: new Date().toISOString(),
        correlationId,
        endpoint,
        category: isTransient ? 'TRANSIENT_NETWORK_ERROR' : 'NETWORK_ERROR',
        message: e.message
      };

      if (isTransient && attempt < maxAttempts) {
        console.info(`[messenger] Retrying transient network error (${correlationId}) in 600ms...`);
        await new Promise(r => setTimeout(r, 600));
        continue;
      }

      state.stats.failed += 1;
      return { error: e.message };
    }
  }
}

async function fetchSenderName(psid) {
  if (state.conversations[psid]?.senderName && !state.conversations[psid].senderName.startsWith('User ')) {
    return state.conversations[psid].senderName;
  }
  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${psid}?fields=first_name,last_name&access_token=${encodeURIComponent(PAGE_TOKEN)}`, {
      signal: AbortSignal.timeout(3500)
    });
    const d = await res.json().catch(() => null);
    if (d && d.first_name) return `${d.first_name} ${d.last_name || ''}`.trim();
  } catch (_) {}
  return `User ${psid.slice(-4)}`;
}

function getConv(psid, name) {
  if (!state.conversations[psid]) {
    state.conversations[psid] = {
      psid, senderName: name || `User ${psid.slice(-4)}`, lastUserAt: Date.now(), lastBotAt: 0,
      idleNudgeSentForInboundAt: 0, closedByUser: false, awaitingOwnerHold: false,
      prefs: { script: 'auto', pronoun: 'আপনি (respectful)', spellingNotes: [] }, summary: '', memoryNotes: [], messages: []
    };
  } else {
    if (name && state.conversations[psid].senderName.startsWith('User ')) state.conversations[psid].senderName = name;
    if (!Array.isArray(state.conversations[psid].memoryNotes)) state.conversations[psid].memoryNotes = [];
  }
  return state.conversations[psid];
}

function detectStyle(text, conv) {
  const t = String(text || '').trim(), low = t.toLowerCase();
  const hasBn = /[\u0980-\u09FF]/.test(t);
  const hasEn = /[a-zA-Z]{2,}/.test(t);
  const hasBanglish = /\b(ami|amar|amr|tumi|tomar|tmr|tui|tor|apni|apnar|ki|kno|keno|kemne|kivabe|kobe|kar|kotha|ekta|ektu|kor|koro|koris|koros|korteso|korcho|kemon|kmn|acho|achen|aso|ase|ache|nai|na|valo|bhalo|kothay|koi|khobor|kalke|ajke|khaiso|khaichis|jabo|jabi|jaba|jao|asbo|asbi|asba|hobe|hoise|hoy|holo|bol|bolo|bolchi|bolen|thak|chup|kichu|bujhi|bujhlam|accha|acha|diba|dibo|lagbe|lage|parba|paro|parbo|parben|thik|bhul|sundor|kharap|khub|onek|sob|shob|eta|ota|sheta|ja|ta|je|to|ar|ebong|assalamu|alaikum|salam|alhamdulillah|inshaallah|mashaallah)\b/.test(low);
  if (hasBn && hasEn) conv.prefs.script = 'Mixed (Bangla+English)';
  else if (hasBn) conv.prefs.script = 'Bengali Script';
  else if (hasBanglish) conv.prefs.script = 'Banglish (Romanized Bengali)';
  else if (hasEn) conv.prefs.script = 'English';
  const profile = getContactProfile(conv.psid);
  conv.prefs.pronoun = assistantEngine.resolveEffectivePronoun(t, profile);
  const tokens = low.match(/\b(khaisi|khaichi|khaicis|khaiso|jabo|jaimu|koris|koros|valo|bhalo|achen|korchen)\b/g);
  if (tokens) {
    tokens.forEach(tk => { if (!conv.prefs.spellingNotes.includes(tk)) conv.prefs.spellingNotes.push(tk); });
    if (conv.prefs.spellingNotes.length > 8) conv.prefs.spellingNotes = conv.prefs.spellingNotes.slice(-8);
  }
}
function pushMsg(psid, role, text) {
  const c = getConv(psid);
  if (role === 'User') {
    c.lastUserAt = Date.now();
    c.closedByUser = assistantEngine.isGoodbyeMessage(text);
    c.awaitingOwnerHold = false;
    detectStyle(text, c);
  } else if (role === 'ZEVIAN' || role === 'Owner') {
    c.lastBotAt = Date.now();
  }
  c.messages.push({ role, text, time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) });
  if (c.messages.length > 40) {
    const older = c.messages.slice(0, 4).map(m => `${m.role}: ${m.text}`).join(' | ');
    c.summary = ((c.summary ? c.summary + ' ; ' : '') + older).slice(-400);
    c.messages = c.messages.slice(-30);
  }
}

async function analyzeMessage(psid, userText) {
  lastGeminiModel = null;
  lastGeminiTestAt = new Date().toISOString();
  if (!GEMINI_API_KEY) { lastGeminiError = 'Missing GEMINI_API_KEY'; return null; }
  const conv = getConv(psid);
  const rawHistory = conv.messages.slice(-16);
  const cleanUserText = String(userText || '').trim();
  const priorHistory = rawHistory.slice();
  if (cleanUserText) {
    const tailParts = cleanUserText.split('\n').map(s => s.trim()).filter(Boolean);
    let idx = tailParts.length - 1;
    while (idx >= 0 && priorHistory.length > 0) {
      const last = priorHistory[priorHistory.length - 1];
      if (last.role === 'User' && String(last.text || '').trim() === tailParts[idx]) {
        priorHistory.pop();
        idx -= 1;
      } else break;
    }
  }
  const history = priorHistory.map(m => `${m.role === 'ZEVIAN' ? 'ZEVIAN' : m.role}: ${m.text}`).join('\n');
  const recentBotReplies = conv.messages.filter(m => m.role === 'ZEVIAN' || m.role === 'Owner').slice(-4).map(m => m.text).join(' | ');
  const activeSt = getActiveStatuses();
  const stBlock = activeSt.length ? activeSt.map(s => `- ${s.text}`).join('\n') : '(None)';
  const kbBlock = state.kbItems.length ? state.kbItems.map(i => `Q: ${i.question} | A: ${i.answer}`).join('\n') : '(None)';
  const contact = getContactProfile(psid);
  const targetPronoun = assistantEngine.resolveEffectivePronoun(cleanUserText, contact);
  conv.prefs.pronoun = targetPronoun;
  const memoryBlock = (conv.memoryNotes && conv.memoryNotes.length) ? conv.memoryNotes.join(' | ') : '(None)';
  const relationshipBlock = contact.relationship === 'wife' && contact.affectionate === true
    ? 'Tagged as Wife/Partner. Be warm, affectionate, attentive, respectful, and natural in her style. Delayed follow_up allowed only when natural.'
    : `Relationship Tag: ${contact.label || 'Default Stranger/Visitor'} (role: ${contact.relationship || 'visitor'}). Do not send wife proactive follow-ups (keep follow_up empty).`;

  const prompt = `${state.config.systemPrompt}

Context:
- Owner Name: ${state.config.ownerDisplayName} (you are his assistant ZEVIAN, NOT Safi himself!)
- Contact Name: ${conv.senderName} | ${relationshipBlock}
- Target Pronoun (MUST STRICTLY OBEY): ${targetPronoun}
- Owner Presence: ${state.ownerPresence}
- Sender Language/Script: ${conv.prefs.script} | Spelling habits: ${conv.prefs.spellingNotes.join(', ') || 'none'}
- Remembered Notes About Contact: ${memoryBlock}
- Recent Assistant Replies (DO NOT repeat verbatim): ${recentBotReplies || '(None)'}
- Approved Active Shareable Owner Statuses (use ONLY if directly relevant):
${stBlock}
- Knowledge Base:
${kbBlock}
- Earlier Conversation Summary: ${conv.summary || '(None)'}
- Earlier Conversation:
${history || '(Brand new conversation — open warmly with Salam along with your answer!)'}
- Latest Message From ${conv.senderName}: "${cleanUserText}"

Return ONLY valid JSON:
{
  "classification": "GENERAL",
  "requires_owner": false,
  "reply": "your smart, respectful, Islamic-polite reply as Safi's assistant ZEVIAN using Target Pronoun (${targetPronoun}) and 1-2 emojis",
  "second_message": "",
  "memory_note": "",
  "follow_up": "",
  "reason": ""
}
Rules reminder:
- Never claim to be Safi; always act as Safi's personal assistant ZEVIAN.
- Never use তুই unless Target Pronoun is "তুই (friend)".
- If the user greeted or asked how you are (e.g. "কেমন আছো/আছেন?"), reply "আলহামদুলিল্লাহ, ভালো আছি" (with Salam if new chat) in "reply" AND put a warm return question in "second_message" (e.g. "আপনি কেমন আছেন? 😊" matching Target Pronoun). Otherwise leave "second_message" as "".
- Only set requires_owner=true when the message strictly asks for Safi's private personal schedule, location, or decision not covered in Active Statuses.`;

  const configuredModel = (process.env.GEMINI_MODEL || '').trim();
  const models = [...new Set([configuredModel, 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'].filter(Boolean))];
  const modelAttempts = [...models, ...models];
  for (let attemptIdx = 0; attemptIdx < modelAttempts.length; attemptIdx++) {
    const m = modelAttempts[attemptIdx];
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
        signal: AbortSignal.timeout(18000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.75, responseMimeType: 'application/json', maxOutputTokens: 1400 }
        })
      });
      const d = await res.json();
      if (!res.ok) {
        lastGeminiError = `${m} HTTP ${res.status}: ${d.error ? d.error.message : 'Error'}`;
        if (res.status === 401 || res.status === 403) return null;
        if (res.status === 429 || res.status === 503) {
          const retrySec = Number(res.headers.get('retry-after')) || 0;
          const waitMs = Math.min(8000, Math.max(1500, retrySec * 1000 || (1500 * (Math.floor(attemptIdx / models.length) + 1))));
          await new Promise(r => setTimeout(r, waitMs));
          continue;
        }
        if ([400, 404, 500, 502, 504].includes(res.status)) continue;
        return null;
      }
      const raw = d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
      if (raw) {
        let parsed = null;
        const cleanRaw = raw.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim();
        try { parsed = JSON.parse(cleanRaw); } catch {
          const jm = cleanRaw.match(/\{[\s\S]*\}/);
          if (jm) { try { parsed = JSON.parse(jm[0]); } catch {} }
        }
        if (!parsed || typeof parsed !== 'object') {
          const rm = cleanRaw.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/) || cleanRaw.match(/"suggested_reply"\s*:\s*"((?:[^"\\]|\\.)*)"/) || cleanRaw.match(/"reply_parts"\s*:\s*\[\s*"((?:[^"\\]|\\.)*)"/);
          const txt = rm ? rm[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : cleanRaw.replace(/[{}\[\]"]/g, '').trim();
          if (txt) parsed = { classification: 'GENERAL', reply: txt, second_message: '', follow_up: '' };
        }
        if (parsed && !parsed.reply_parts && (parsed.reply || parsed.suggested_reply)) {
          parsed.reply_parts = [parsed.reply || parsed.suggested_reply];
        }
        const allowed = ['GENERAL', 'PERSONAL', 'UNCERTAIN', 'SENSITIVE', 'URGENT', 'COMPLAINT', 'SPAM', 'FOLLOW_UP'];
        const classification = String(parsed?.classification || 'GENERAL').toUpperCase();
        const safeClass = allowed.includes(classification) ? classification : 'GENERAL';
        const requiresOwner = Boolean(parsed?.requires_owner) && safeClass === 'PERSONAL';
        const suggestions = Array.isArray(parsed?.owner_suggestions) ? parsed.owner_suggestions.slice(0, 4).map(v => withEmoji(v, '🙂')) : [];
        const replyPlan = replyPlanEngine.normalizeReplyPlan(parsed || {});
        const directCandidate = String(parsed?.reply || parsed?.suggested_reply || '').trim();
        const resolvedReply = (replyPlan.parts && replyPlan.parts[0]) || (directCandidate ? withEmoji(directCandidate, '🙂') : '');
        const secondRaw = String(parsed?.second_message || '').trim().slice(0, 400);
        const secondMsg = secondRaw ? withEmoji(secondRaw, '😊') : '';
        const memNote = typeof parsed?.memory_note === 'string' ? parsed.memory_note.trim().slice(0, 140) : '';
        lastGeminiError = null;
        lastGeminiModel = m;
        console.info('[gemini] reply generated', JSON.stringify({ model: m, sender: String(psid).slice(-4), chars: resolvedReply.length, hasSecond: Boolean(secondMsg), requiresOwner }));
        return {
          classification: safeClass,
          confidence: Math.max(0, Math.min(1, Number(parsed?.confidence) || 0.9)),
          requires_owner: requiresOwner,
          reason: String(parsed?.reason || (requiresOwner ? 'Owner confirmation needed' : 'Direct smart reply')).slice(0, 250),
          reply_policy: resolvedReply ? 'SEND' : 'NO_REPLY',
          reply_parts: resolvedReply ? [withEmoji(resolvedReply, '🙂')] : [],
          second_message: !requiresOwner ? secondMsg : '',
          memory_note: memNote,
          suggested_reply: resolvedReply ? withEmoji(resolvedReply, '🙂') : '',
          owner_suggestions: suggestions.length ? suggestions : fallbackSuggestions(conv.prefs.script),
          follow_up: !requiresOwner && typeof parsed?.follow_up === 'string' ? parsed.follow_up.trim().slice(0, 400) : ''
        };
      }
    } catch (e) { lastGeminiError = `${m}: ${e.message}`; }
  }
  return null;
}

function escalate(psid, name, q, cls, reason, suggs = []) {
  state.pendingCounter += 1; state.stats.escalated += 1;
  const pid = `PR-${state.pendingCounter}`;
  const clean = (Array.isArray(suggs) && suggs.length ? suggs.slice(0, 4) : fallbackSuggestions(getConv(psid).prefs.script)).map(v => withEmoji(v, '🙂'));
  state.pendingReplies[pid] = { id: pid, psid, senderName: name, question: q, classification: cls, reason, suggestions: clean, status: 'WAITING' };
  if (tgBot && ADMIN_CHAT_ID) {
    const sLines = clean.map((s, i) => `${i + 1}. ${s}`).join('\n');
    const sugEmoji = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];
    const sRow = clean.map((_, i) => ({ text: `${sugEmoji[i] || '✅'} পাঠান`, callback_data: `sugg:${pid}:${i}` }));
    tgBot.sendMessage(ADMIN_CHAT_ID, `🚨 ZEVIAN — ${cls} QUESTION\n\n🆔 ${pid} | 👤 ${name}\n💬 PSID: ${psid}\n💡 ${reason}\n\n❓ Message:\n${q}\n\n✨ AI Suggestions (1-Tap Send):\n${sLines}`, {
      reply_markup: {
        inline_keyboard: [
          sRow,
          [{ text: '✍️ কাস্টম রিপ্লাই', callback_data: `reply:${pid}` }, { text: '🔄 নতুন সাজেশন', callback_data: `regen:${pid}` }],
          [{ text: '💬 হিস্ট্রি', callback_data: `view:${psid}` }, { text: '🚫 ইগনোর', callback_data: `ignore:${pid}` }, { text: '⛔ ব্লক', callback_data: `block:${psid}` }]
        ]
      }
    }).catch(() => {});
  }
}

async function sendOwnerReply(psid, text, pid = null, options = {}) {
  const safeText = withEmoji(text, '🙂');
  const res = await callGraph('me/messages', { recipient: { id: psid }, message: { text: safeText } }, options);
  if (res && res.message_id) {
    pushMsg(psid, 'Owner', safeText);
    state.stats.ownerReplied += 1;
    if (pid && state.pendingReplies[pid]) {
      state.pendingReplies[pid].status = 'ANSWERED';
      state.pendingReplies[pid].ownerReply = safeText;
    }
    return true;
  }
  return false;
}

async function sendPageReply(psid, text, role = 'ZEVIAN', options = {}) {
  const safeText = withEmoji(text, '🙂');
  const res = await callGraph('me/messages', { recipient: { id: psid }, message: { text: safeText } }, options);
  if (res && res.message_id) {
    pushMsg(psid, role, safeText);
    if (role === 'ZEVIAN') state.stats.autoReplied += 1;
    return true;
  }
  return false;
}

async function sendPageReplySequence(psid, parts, role = 'ZEVIAN', options = {}) {
  const clean = Array.isArray(parts) ? parts.map(p => String(p || '').trim()).filter(Boolean).slice(0, 1) : [];
  if (!clean.length) return { sent: 0, complete: true };
  let sent = 0;
  for (const part of clean) {
    const ok = await sendPageReply(psid, part, role, options);
    if (!ok) return { sent, complete: false };
    sent += 1;
  }
  return { sent, complete: true };
}

app.get('/webhook', (req, res) => {
  const verifyToken = (process.env.FB_VERIFY_TOKEN || '').trim();
  if (!verifyToken) return res.status(503).send('Webhook verification is not configured');
  if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === verifyToken) {
    return res.status(200).send(String(req.query['hub.challenge'] || ''));
  }
  return res.sendStatus(403);
});

app.post('/webhook', async (req, res) => {
  if (!verifySig(req)) { console.warn('[webhook] rejected request: signature verification failed'); return res.sendStatus(403); }
  const body = req.body;
  if (body.object !== 'page') return res.sendStatus(404);
  console.info('[webhook] accepted page event', JSON.stringify({ entries: (body.entry || []).length }));
  res.status(200).send('EVENT_RECEIVED');
  if (!state.config.masterActive) return;

  for (const entry of body.entry || []) {
    const pageId = entry.id;
    if (entry.messaging && state.config.pageDmEnabled) {
      for (const ev of entry.messaging) {
        const psid = ev.sender?.id, mid = ev.message?.mid;
        if (!psid || psid === pageId || ev.message?.is_echo || state.blockedUsers.includes(psid)) continue;
        if (mid && processedIds.has(mid)) continue;
        if (mid) {
          processedIds.add(mid);
          if (processedIds.size > 5000) processedIds.delete(processedIds.values().next().value);
        }
        state.stats.totalIn += 1;
        const name = await fetchSenderName(psid);
        const conv = getConv(psid, name);

        if (!ev.message?.text && ev.message?.attachments?.length) {
          const att = ev.message.attachments[0];
          if (ev.message.sticker_id) {
            await sendPageReply(psid, conv.prefs.script === 'English' ? 'Nice sticker! 😊' : conv.prefs.script === 'Banglish' ? 'Sundor sticker! 😊' : 'বাহ, সুন্দর স্টিকার! 😊', 'ZEVIAN'); } else if (att?.type === 'image') { await sendPageReply(psid, conv.prefs.script === 'English' ? 'Got your image, thanks! 😊' : conv.prefs.script === 'Banglish' ? 'Chobi-ta peyechi, dhonnobad! 😊' : 'ছবিটা পেয়েছি, ধন্যবাদ! 😊', 'ZEVIAN'); escalate(psid, name, '[IMAGE attachment received]', 'UNCERTAIN', 'User sent image media', ''); } else if (att?.type === 'audio') { await sendPageReply(psid, conv.prefs.script === 'English' ? 'Got your voice message, listening now 🎧😊' : conv.prefs.script === 'Banglish' ? 'Voice message-ta peyechi, shune janacchi 🎧😊' : 'ভয়েস মেসেজটা পেয়েছি, শুনে জানাচ্ছি 🎧😊', 'ZEVIAN'); escalate(psid, name, '[AUDIO attachment received]', 'UNCERTAIN', 'User sent audio media', '');
          } else {
            await sendPageReply(psid, conv.prefs.script === 'English' ? 'I received your attachment. I will review it and get back to you 🙂' : 'তোমার পাঠানো ফাইল/ছবি পেয়েছি। দেখে জানাচ্ছি 🙂', 'ZEVIAN');
            escalate(psid, name, `[${String(att.type || 'file').toUpperCase()} attachment received]`, 'UNCERTAIN', `User sent ${att.type || 'file'} media`, fallbackSuggestions(conv.prefs.script));
          }
          continue;
        }
        const text = ev.message?.text;
        if (!text) continue;
        console.info('[webhook] inbound text accepted', JSON.stringify({ sender: String(psid).slice(-4), messageId: mid || null, length: text.length }));
        pushMsg(psid, 'User', text);

        // ── Fast-path: pure emoji-only messages (instant, no Gemini call) ──
        if (assistantEngine.isEmojiOnly(text)) {
          const emojiReply = assistantEngine.buildEmojiReply(text, conv.prefs.script);
          await sendPageReply(psid, emojiReply, 'ZEVIAN');
          continue;
        }

        // Non-blocking typing indicator so the user sees instant activity
        callGraph('me/messages', { recipient: { id: psid }, sender_action: 'typing_on' }).catch(() => {});

        // Silently capture reminders/tasks if requested, without hijacking the smart AI reply
        const relayIntent = assistantEngine.classifyRelayIntent(text);
        if (relayIntent.isRelay || isTaskIntent(text)) {
          addOwnerTask(psid, name, text);
        }

        // Route ALL text messages to Gemini AI (short 1500ms debounce to merge split bubbles)
        const dbMap = global.__msgDebounce || (global.__msgDebounce = new Map());
        const prevDb = dbMap.get(psid);
        if (prevDb) clearTimeout(prevDb.timer);
        const dbTexts = prevDb ? [...prevDb.texts, text] : [text];
        const dbTimer = setTimeout(async () => {
          try {
            dbMap.delete(psid);
            const debouncedText = dbTexts.join('\n');
            const ai = await analyzeMessage(psid, debouncedText);
            if (!ai) {
              // Graceful fallback only if Gemini is completely unreachable
              const greetingFb = assistantEngine.classifyGreeting(debouncedText);
              const activityFb = assistantEngine.classifyActivityQuestion(debouncedText);
              const fbText = greetingFb.kind === 'greeting'
                ? assistantEngine.buildGreetingReply(greetingFb.script)
                : activityFb.kind === 'assistant_activity'
                ? assistantEngine.buildAssistantActivityReply(activityFb.script, debouncedText)
                : fallbackUserReply(conv.prefs.script, Boolean(tgBot && ADMIN_CHAT_ID));
              await sendPageReply(psid, fbText, 'ZEVIAN');
              escalate(psid, name, debouncedText, 'UNCERTAIN', `Gemini unavailable: ${lastGeminiError || 'all model attempts failed'}`, fallbackSuggestions(conv.prefs.script));
              return;
            }
            const cls = (ai.classification || 'GENERAL').toUpperCase();
            if (cls === 'SPAM') return;

            const hasReply = Array.isArray(ai.reply_parts) && ai.reply_parts.length > 0 && ai.reply_parts[0];
            if (ai.memory_note) {
              if (!Array.isArray(conv.memoryNotes)) conv.memoryNotes = [];
              if (!conv.memoryNotes.includes(ai.memory_note)) {
                conv.memoryNotes.push(ai.memory_note);
                if (conv.memoryNotes.length > 6) conv.memoryNotes = conv.memoryNotes.slice(-6);
              }
            }
            if (!ai.requires_owner && hasReply) {
              const replyParts = ai.reply_parts.slice(0, 1);
              const delivery = await sendPageReplySequence(psid, replyParts, 'ZEVIAN');
              let secondSentText = '';
              if (delivery.complete && ai.second_message && !assistantEngine.isGoodbyeMessage(debouncedText)) {
                callGraph('me/messages', { recipient: { id: psid }, sender_action: 'typing_on' }).catch(() => {});
                await new Promise(r => setTimeout(r, 1600));
                const ok2 = await sendPageReply(psid, ai.second_message, 'ZEVIAN');
                if (ok2) secondSentText = ai.second_message;
              }
              if (delivery.complete && tgBot && ADMIN_CHAT_ID) {
                const replySummary = secondSentText ? `${replyParts[0]}\n↪️ ${secondSentText}` : replyParts[0];
                tgBot.sendMessage(ADMIN_CHAT_ID, `💬 *ZEVIAN* (${cls})\n👤 ${name} (\`${psid}\`)\n🗣️ ${conv.prefs.script} | ${conv.prefs.pronoun}\n📩 ${debouncedText}\n🤖 ${replySummary}`, {
                  parse_mode: 'Markdown',
                  reply_markup: {
                    inline_keyboard: [[
                      { text: '🤝 ফ্রেন্ড (তুই)', callback_data: `settag:${psid}:friend` },
                      { text: '🙂 পরিচিত (তুমি)', callback_data: `settag:${psid}:known` },
                      { text: '🎩 সম্মান (আপনি)', callback_data: `settag:${psid}:formal` }
                    ]]
                  }
                }).catch(() => {});
              }
              if (delivery.complete && ai.follow_up) scheduleRelationshipFollowup(psid, conv, ai.follow_up, conv.lastUserAt);
            } else if (ai.requires_owner) {
              conv.awaitingOwnerHold = true;
              const isTui = /tui|তুই/i.test(conv.prefs.pronoun);
              const isTumi = /tumi|তুমি/i.test(conv.prefs.pronoun);
              const holdMsg = conv.prefs.script === 'Banglish (Romanized Bengali)'
                ? (isTui ? 'Wait kor, Safi-ke janacchi—reply pele bolbo 🙂' : isTumi ? 'Ektu opekkha koro, ami Safi bhai-ke janacchi InshaAllah 🙂' : 'Ektu opekkha korun, ami Safi bhai-ke janacchi InshaAllah 🙂')
                : conv.prefs.script === 'English'
                ? 'I am checking with Safi and will let you know shortly, InshaAllah 🙂'
                : (isTui ? 'একটু অপেক্ষা কর, আমি সাফিকে জানাচ্ছি ইনশাআল্লাহ 🙂' : isTumi ? 'একটু অপেক্ষা করো, আমি সাফি ভাইকে জানাচ্ছি ইনশাআল্লাহ 🙂' : 'অনুগ্রহ করে একটু অপেক্ষা করুন, আমি সাফি ভাইকে জানিয়ে দিচ্ছি ইনশাআল্লাহ 🙂');
              await sendPageReply(psid, holdMsg, 'ZEVIAN');
              escalate(psid, name, debouncedText, cls, ai.reason || 'Owner approval needed', ai.owner_suggestions || fallbackSuggestions(conv.prefs.script));
            } else {
              await sendPageReply(psid, fallbackUserReply(conv.prefs.script, Boolean(tgBot && ADMIN_CHAT_ID)), 'ZEVIAN');
              escalate(psid, name, debouncedText, cls, ai.reason || 'No AI reply generated', ai.owner_suggestions || fallbackSuggestions(conv.prefs.script));
            }
          } catch (e) { console.error('Debounce error:', e); }
        }, 1500);
        dbMap.set(psid, { texts: dbTexts, timer: dbTimer });
      }
    }
    if (entry.changes) {
      for (const ch of entry.changes) {
        if (ch.field === 'feed' && ch.value?.item === 'comment' && ch.value?.verb === 'add') {
          const cid = ch.value.comment_id, fid = ch.value.from?.id, fn = ch.value.from?.name || 'Friend', ct = ch.value.message || '';
          if (!cid || fid === pageId || !ct || processedIds.has(cid)) continue;
          processedIds.add(cid);
          if (processedIds.size > 5000) processedIds.delete(processedIds.values().next().value);
          const ai = await analyzeMessage(`c_${fid || cid}`, `[Post Comment]: ${ct}`);
          const rep = withEmoji((ai && ai.suggested_reply) || `ধন্যবাদ ${fn}! কীভাবে সাহায্য করতে পারি?`, '😊');
          if (state.config.commentReplyEnabled) await callGraph(`${cid}/comments`, { message: `ধন্যবাদ ${fn}! আপনার ইনবক্সে বিস্তারিত পাঠিয়ে দেওয়া হয়েছে 😊` });
          if (state.config.commentInboxEnabled) await callGraph(`${pageId}/messages`, { recipient: { comment_id: cid }, message: { text: rep } });
        }
      }
    }
  }
});

if (BOT_TOKEN) {
  tgBot = new TelegramBot(BOT_TOKEN, { polling: false });
  tgBot.on('polling_error', err => console.error('TG Polling Error:', err.code || err.message));
  // Register native Telegram Slash Command Menu automatically!
  tgBot.setMyCommands([
    { command: 'start', description: 'ZEVIAN কন্ট্রোল প্যানেল খুলুন' },
    { command: 'testmeta', description: 'Meta Graph API ও পেজ পারমিশন টেস্ট করুন' },
    { command: 'status', description: 'সিস্টেম ও বটের বর্তমান অবস্থা দেখুন' },
    { command: 'online', description: 'Owner online presence চালু করুন' },
    { command: 'offline', description: 'Owner offline presence চালু করুন' },
    { command: 'tasks', description: 'Owner reminder ও task দেখুন' },
    { command: 'snooze', description: 'Reminder পরে দেখানোর জন্য Snooze করুন' },
    { command: 'delete_task', description: 'একটি Reminder archive করুন' },
    { command: 'done', description: 'একটি task সম্পন্ন করুন' },
    { command: 'tag', description: 'কন্টাক্ট ট্যাগ (friend/known/wife/formal)' },
    { command: 'untag', description: 'কন্টাক্টের custom tag সরান' },
    { command: 'tags', description: 'Tagged contacts দেখুন' },
    { command: 'nudge', description: 'চুপ থাকলে ভদ্র খোঁজ-খবর (on/off)' },
    { command: 'help', description: 'কোন কমান্ড দিয়ে কী কাজ হয় তা দেখুন' },
    { command: 'pending', description: 'অপেক্ষমাণ (Pending) প্রশ্নগুলো দেখুন' },
    { command: 'inbox', description: 'সাম্প্রতিক চ্যাট ও ইউজার স্টাইল দেখুন' },
    { command: 'setstatus', description: 'নতুন Live Owner Status সেট করুন' },
    { command: 'mystatus', description: 'বর্তমানে চালু থাকা Status দেখুন' },
    { command: 'clearstatus', description: 'সব Active Status বন্ধ করুন' },
    { command: 'reply', description: 'নির্দিষ্ট প্রশ্নে উত্তর পাঠান' },
    { command: 'ignore', description: 'কোনো পেন্ডিং প্রশ্ন বাদ দিন' },
    { command: 'history', description: 'ইউজারের চ্যাট হিস্ট্রি দেখুন' },
    { command: 'memory', description: 'মেমোরি স্ট্যাটাস দেখুন বা ক্লিয়ার করুন' },
    { command: 'addkb', description: 'FAQ / Knowledge Base-এ তথ্য যোগ করুন' },
    { command: 'setprompt', description: 'AI-এর নির্দেশনা (Prompt) বদলান' },
    { command: 'block', description: 'নির্দিষ্ট ইউজারকে ব্লক করুন' },
    { command: 'unblock', description: 'ব্লক করা ইউজার আনব্লক করুন' },
    { command: 'analytics', description: 'মেসেজ ও রিপ্লাইয়ের পরিসংখ্যান দেখুন' },
    { command: 'testgemini', description: 'Gemini ও Banglish Mirror টেস্ট করুন' }
  ]).catch(() => {});

  // Owner controls must be disabled unless an explicit Telegram admin chat ID is configured.
  const isOwner = cid => Boolean(ADMIN_CHAT_ID) && String(cid) === String(ADMIN_CHAT_ID);
  const sendMenu = cid => {
    const wait = Object.values(state.pendingReplies).filter(p => p.status === 'WAITING').length;
    const act = getActiveStatuses();
    tgBot.sendMessage(cid, `🤖 *ZEVIAN v5.1 Control Center*\n• Owner Presence: ${state.ownerPresence === 'online' ? '🟢 ONLINE' : '🌙 OFFLINE'}\n• Master: ${state.config.masterActive ? '✅ ON' : '⏸ PAUSED'} | Mode: *Banglish Mirror*\n• Gemini: ${lastGeminiModel ? '✅ ' + lastGeminiModel : (lastGeminiError ? '⚠️ Error (/testgemini)' : '⏳ Not tested yet')}\n• Active Status: _${act.length ? act[0].text : 'কোনো Status নেই'}_\n• Active Chats: ${Object.keys(state.conversations).length} | Pending: ${wait} | Auto: ${state.stats.autoReplied}`, {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [{ text: state.ownerPresence === 'online' ? '🌙 অফলাইন করুন' : '🟢 অনলাইন করুন', callback_data: 'presence_toggle' }, { text: '📌 Tasks দেখুন', callback_data: 'show_tasks' }],
          [{ text: state.config.masterActive ? '⏸️ বট পজ করুন' : '▶️ বট চালু করুন', callback_data: 'toggle' }, { text: state.config.idleNudgeEnabled !== false ? '💬 ফলো-আপ: ✅ চালু' : '💬 ফলো-আপ: ⏸️ বন্ধ', callback_data: 'nudge_toggle' }],
          [{ text: '🔔 পেন্ডিং দেখুন', callback_data: 'list_pending' }, { text: '📍 আমার স্ট্যাটাস', callback_data: 'show_st' }],
          [{ text: '📊 পরিসংখ্যান', callback_data: 'show_an' }, { text: '📖 সব কমান্ড দেখুন', callback_data: 'show_help' }],
          [{ text: '🧹 মেমোরি ক্লিয়ার', callback_data: 'clear_mem' }]
        ]
      }
    });
  };

  const sendHelp = cid => {
    const txt = `📖 *ZEVIAN — কোন কমান্ড দিয়ে কী কাজ হয়:*\n\n` +
      `🎛️ *প্যানেল ও স্ট্যাটাস:*\n` +
      `• /start বা /status — মূল কন্ট্রোল প্যানেল ও লাইভ স্ট্যাটাস দেখুন\n` +
      `• /analytics — মোট ইনকামিং, AI রিপ্লাই ও মালিকের রিপ্লাই রিপোর্ট\n` +
      `• /online — আপনি অনলাইনে; ব্যক্তিগত প্রশ্ন আপনার কাছে পাঠাবে\n` +
      `• /offline — আপনি অনলাইনে নেই; ZEVIAN নিজে সামলাবে\n` +
      `• /tasks — Reminders দেখুন; /done TK-201 দিয়ে সম্পন্ন করুন\n` +
      `• /snooze TK-201 1d — পরে দেখান; /delete_task TK-201 — archive\n` +
      `• /tag PSID friend|known|wife|formal — বন্ধু (তুই), পরিচিত (তুমি), Wife বা সম্মান (আপনি) সেট করুন\n` +
      `• /untag PSID — কাস্টম সম্পর্ক সরান; /tags — ট্যাগ লিস্ট\n` +
      `• /nudge on বা off — চুপ থাকলে ভদ্র খোঁজ নেওয়া চালু/বন্ধ করুন\n` +
      `• /testgemini — Gemini AI ও Banglish Mirror মোড টেস্ট করুন\n\n` +
      `📍 *Live Owner Status (অটো-এক্সপায়ারি):*\n` +
      `• \`/setstatus আমি বাইরে যাচ্ছি\` — নতুন স্ট্যাটাস সেট করুন (অথবা সরাসরি মেসেজ লিখুন)\n` +
      `• /mystatus — বর্তমানে চালু থাকা Status দেখুন\n` +
      `• /clearstatus — সব Active Status বন্ধ করুন\n\n` +
      `💬 *ইনবক্স ও পেন্ডিং প্রশ্ন কন্ট্রোল:*\n` +
      `• /pending — যেসব প্রশ্নে আপনার উত্তর লাগবে সেগুলো দেখুন\n` +
      `• \`/reply PR-1001 আপনার উত্তর\` — নির্দিষ্ট প্রশ্নে মেসেঞ্জারে উত্তর পাঠান\n` +
      `• \`/ignore PR-1001\` — পেন্ডিং প্রশ্ন বাদ দিন\n` +
      `• /inbox — সাম্প্রতিক চ্যাট ও প্রতিটি ইউজারের ভাষা/প্রোনাউন দেখুন\n` +
      `• \`/history <PSID>\` — নির্দিষ্ট ইউজারের আগের চ্যাট হিস্ট্রি দেখুন\n\n` +
      `🧠 *মেমোরি, FAQ ও সিকিউরিটি:*\n` +
      `• /memory — মেমোরি ও ইউজার প্রোফাইল দেখুন\n` +
      `• \`/addkb প্রশ্ন | উত্তর\` — Knowledge Base-এ নতুন FAQ যুক্ত করুন\n` +
      `• \`/setprompt নতুন নির্দেশনা\` — AI-এর কথা বলার ধরন বদলান\n` +
      `• \`/block <PSID>\` এবং \`/unblock <PSID>\` — ইউজার ব্লক/আনব্লক করুন`;
    tgBot.sendMessage(cid, txt, { parse_mode: 'Markdown' });
  };

  const askStatus = (cid, txt) => {
    pendingDraftStatus = txt.trim();
    tgBot.sendMessage(cid, `📍 *এই তথ্যটি Active Status হিসেবে রাখব?*\n\n_"${pendingDraftStatus}"_`, {
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: [[{ text: '⏰ ১ ঘণ্টা শেয়ার', callback_data: 'st:share:60' }, { text: '🕐 ৩ ঘণ্টা শেয়ার', callback_data: 'st:share:180' }], [{ text: '🕕 ৬ ঘণ্টা শেয়ার', callback_data: 'st:share:360' }, { text: '🔒 প্রাইভেট রাখুন', callback_data: 'st:private:360' }], [{ text: '❌ বাতিল', callback_data: 'st:cancel' }]] }
    });
  };

  tgBot.onText(/\/(start|panel|status)$/, m => isOwner(m.chat.id) && sendMenu(m.chat.id));
  tgBot.onText(/\/help/i, m => isOwner(m.chat.id) && sendHelp(m.chat.id));
  tgBot.onText(/\/online$/i, m => {
    if (!isOwner(m.chat.id)) return;
    state.ownerPresence = 'online';
    const open = state.ownerTasks.filter(t => t.status === 'OPEN');
    const visible = open.filter(t => !t.snoozedUntil || t.snoozedUntil <= Date.now());
    visible.forEach(t => { t.notifiedAt = Date.now(); });
    const summary = visible.slice(0, 15).map(t => t.id + ' [' + (t.priority || 'NORMAL') + ']' + (t.dueAt ? ' • ' + new Date(t.dueAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' }) : '') + ' — ' + t.senderName + ': ' + t.title).join('\n');
    tgBot.sendMessage(m.chat.id, '🟢 Owner presence: ONLINE\nএখন ব্যক্তিগত প্রশ্ন আপনার কাছে পাঠানো হবে।\n\n📌 Due / Ready Reminder: ' + visible.length + ' / ' + open.length + '\n' + (summary || 'এখন কোনো Ready Reminder নেই।') + '\n\n/tasks দিয়ে সব দেখুন • /done TK-201');
    sendMenu(m.chat.id);
  });
  tgBot.onText(/\/offline$/i, m => {
    if (!isOwner(m.chat.id)) return;
    state.ownerPresence = 'offline';
    tgBot.sendMessage(m.chat.id, '🌙 Owner presence: OFFLINE\nএখন ব্যক্তিগত প্রশ্নে ZEVIAN ভদ্রভাবে জানাবে আপনি অনলাইনে নেই এবং প্রয়োজন বুঝে Reminder তৈরি করবে 🙂');
    sendMenu(m.chat.id);
  });
  tgBot.onText(/\/snooze\s+(TK-\d+)\s+(1h|3h|6h|1d|2d)/i, (m, match) => {
    if (!isOwner(m.chat.id)) return;
    const task = state.ownerTasks.find(t => t.id.toUpperCase() === match[1].toUpperCase() && t.status === 'OPEN');
    if (!task) return tgBot.sendMessage(m.chat.id, 'Open Task পাওয়া যায়নি।');
    const duration = { '1h': 3600000, '3h': 10800000, '6h': 21600000, '1d': 86400000, '2d': 172800000 }[match[2].toLowerCase()];
    task.snoozedUntil = Date.now() + duration;
    tgBot.sendMessage(m.chat.id, '⏰ ' + task.id + ' Snooze করা হয়েছে: ' + match[2]);
  });
  tgBot.onText(/\/delete_task\s+(TK-\d+)/i, (m, match) => {
    if (!isOwner(m.chat.id)) return;
    const task = state.ownerTasks.find(t => t.id.toUpperCase() === match[1].toUpperCase());
    if (!task) return tgBot.sendMessage(m.chat.id, 'Task ID পাওয়া যায়নি।');
    task.status = 'DELETED'; task.deletedAt = Date.now();
    tgBot.sendMessage(m.chat.id, '🗑️ ' + task.id + ' archive করা হয়েছে।');
  });
  tgBot.onText(/\/tasks$/i, m => {
    if (!isOwner(m.chat.id)) return;
    const open = state.ownerTasks.filter(t => t.status === 'OPEN');
    const formatTask = t => t.id + ' [' + (t.priority || 'NORMAL') + ']' + (t.dueAt ? ' • Due ' + new Date(t.dueAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' }) : '') + (t.snoozedUntil && t.snoozedUntil > Date.now() ? ' • Snoozed' : '') + '\n' + t.senderName + ': ' + t.title;
    tgBot.sendMessage(m.chat.id, open.length ? '📌 Open Reminders (' + open.length + ')\n\n' + open.slice(0, 30).map(formatTask).join('\n\n') + '\n\n/done TK-201 • /snooze TK-201 1d • /delete_task TK-201' : '✅ কোনো Open Reminder নেই 🙂');
  });
  tgBot.onText(/\/done\s+(TK-\d+)/i, (m, match) => {
    if (!isOwner(m.chat.id)) return;
    const task = state.ownerTasks.find(t => t.id.toUpperCase() === match[1].toUpperCase());
    if (!task) return tgBot.sendMessage(m.chat.id, 'এই Task ID পাওয়া যায়নি।');
    task.status = 'DONE'; task.completedAt = Date.now();
    tgBot.sendMessage(m.chat.id, '✅ ' + task.id + ' সম্পন্ন হিসেবে চিহ্নিত হয়েছে।');
  });
  tgBot.onText(/\/tag\s+(\S+)\s+([\s\S]+)/i, (m, match) => {
    if (!isOwner(m.chat.id)) return;
    const psid = match[1].trim(), parsed = assistantEngine.parseTagCommand(match[2].trim());
    state.contactProfiles[psid] = { ...getContactProfile(psid), ...parsed };
    if (state.conversations[psid]) state.conversations[psid].prefs.pronoun = assistantEngine.resolveEffectivePronoun('', state.contactProfiles[psid]);
    tgBot.sendMessage(m.chat.id, `🏷️ কন্টাক্ট ট্যাগ আপডেট হয়েছে: *${parsed.label}*\nএখন থেকে ব্যবহার করবে: *${assistantEngine.resolveEffectivePronoun('', state.contactProfiles[psid])}*`, { parse_mode: 'Markdown' });
  });
  tgBot.onText(/\/nudge(?:\s+(on|off))?/i, (m, match) => {
    if (!isOwner(m.chat.id)) return;
    const arg = (match[1] || '').toLowerCase();
    if (arg === 'on') state.config.idleNudgeEnabled = true;
    else if (arg === 'off') state.config.idleNudgeEnabled = false;
    else state.config.idleNudgeEnabled = state.config.idleNudgeEnabled === false;
    tgBot.sendMessage(m.chat.id, state.config.idleNudgeEnabled ? '✅ ভদ্র ফলো-আপ (কেউ চুপ থাকলে ২ মিনিট পর একবার খোঁজ নেওয়া) চালু হয়েছে।' : '⏸️ ভদ্র ফলো-আপ বন্ধ করা হয়েছে।');
  });
  tgBot.onText(/\/untag\s+(\S+)/i, (m, match) => {
    if (!isOwner(m.chat.id)) return;
    delete state.contactProfiles[match[1].trim()];
    tgBot.sendMessage(m.chat.id, '🏷️ কাস্টম সম্পর্ক/টোন সরানো হয়েছে।');
  });
  tgBot.onText(/\/tags$/i, m => {
    if (!isOwner(m.chat.id)) return;
    const entries = Object.entries(state.contactProfiles);
    tgBot.sendMessage(m.chat.id, entries.length ? '🏷️ Tagged Contacts\n\n' + entries.map(([id,p]) => id + ' — ' + p.label).join('\n') : 'এখনো কোনো কন্টাক্ট ট্যাগ করা হয়নি।');
  });
  tgBot.onText(/\/analytics/, m => isOwner(m.chat.id) && tgBot.sendMessage(m.chat.id, `📊 *ZEVIAN Analytics*\n• Incoming: ${state.stats.totalIn}\n• Outgoing: ${state.stats.totalOut}\n• Auto-Replied (AI): ${state.stats.autoReplied}\n• Escalated to Owner: ${state.stats.escalated}\n• Owner Replies: ${state.stats.ownerReplied}\n• Failed: ${state.stats.failed}`, { parse_mode: 'Markdown' }));
  tgBot.onText(/\/mystatus/, m => { if (!isOwner(m.chat.id)) return; const l = getActiveStatuses(); tgBot.sendMessage(m.chat.id, l.length ? `📍 *Active Shareable Statuses:*\n` + l.map(s => `• \`${s.id}\`: ${s.text} (${s.expiresLabel})`).join('\n') : '📍 কোনো Active Status নেই। সেট করতে লিখুন: `/setstatus আমি বাইরে যাচ্ছি`', { parse_mode: 'Markdown' }); });
  tgBot.onText(/\/clearstatus/, m => { if (!isOwner(m.chat.id)) return; state.ownerStatuses.forEach(s => { s.active = false; }); tgBot.sendMessage(m.chat.id, '🛑 সব Active Status বন্ধ করা হয়েছে।'); });
  tgBot.onText(/\/setstatus ([\s\S]+)/, (m, match) => isOwner(m.chat.id) && askStatus(m.chat.id, match[1]));
  tgBot.onText(/\/inbox/, m => { if (!isOwner(m.chat.id)) return; const l = Object.values(state.conversations).slice(-8); tgBot.sendMessage(m.chat.id, l.length ? l.map(c => `👤 *${c.senderName}* (\`${c.psid}\`)\n🗣️ ${c.prefs.script} | ${c.prefs.pronoun}\n└ ${c.messages[c.messages.length - 1]?.text || ''}`).join('\n\n') : '💬 কোনো চ্যাট নেই।', { parse_mode: 'Markdown' }); });
  tgBot.onText(/\/history (\S+)/, (m, match) => { if (!isOwner(m.chat.id)) return; const c = state.conversations[match[1].trim()]; tgBot.sendMessage(m.chat.id, c ? `💬 *${c.senderName} History:*\n` + c.messages.slice(-12).map(x => `[${x.time}] *${x.role}:* ${x.text}`).join('\n') : '⚠️ এই PSID-র কোনো হিস্ট্রি পাওয়া যায়নি।', { parse_mode: 'Markdown' }); });
  tgBot.onText(/\/memory/, m => { if (!isOwner(m.chat.id)) return; tgBot.sendMessage(m.chat.id, `🧠 *ZEVIAN Memory Status*\n• Saved Conversations: ${Object.keys(state.conversations).length}\n• Active Statuses: ${getActiveStatuses().length}\n• Knowledge Base Items: ${state.kbItems.length}\n• Blocked Users: ${state.blockedUsers.length}`, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '🧹 কনভার্সেশন মেমোরি ক্লিয়ার', callback_data: 'clear_mem' }]] } }); });
  tgBot.onText(/\/testgemini/, async m => {
    if (!isOwner(m.chat.id)) return;
    const r = await analyzeMessage('test_bn', 'ki obostha?');
    if (!r) return tgBot.sendMessage(m.chat.id, `❌ Gemini test failed: ${lastGeminiError || 'No response'}`);
    const reply = (r.reply_parts || []).join(' | ') || r.suggested_reply || (r.requires_owner ? 'OWNER_REVIEW' : 'NO_REPLY');
    tgBot.sendMessage(m.chat.id, `✅ Gemini API reachable\nModel: ${lastGeminiModel || 'unknown'}\nInput: ki obostha?\nClass: ${r.classification}\nPolicy: ${r.reply_policy}\nReply: ${reply}`);
  });
  tgBot.onText(/^\/extendtoken(?:\s+([\s\S]+))?$/i, async (m, match) => { if (!isOwner(m.chat.id)) return; const shortToken = (match[1] || '').trim(); if (!shortToken) return tgBot.sendMessage(m.chat.id, 'Usage: /extendtoken <short_lived_user_token>'); if (!APP_ID || !APP_SECRET) return tgBot.sendMessage(m.chat.id, '❌ FB_APP_ID এবং FB_APP_SECRET সেট করা নেই! Render-এ যোগ করুন।'); await tgBot.sendMessage(m.chat.id, '⏳ Long-lived Zevian Page Token বের করা হচ্ছে...'); try { const exRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(APP_ID)}&client_secret=${encodeURIComponent(APP_SECRET)}&fb_exchange_token=${encodeURIComponent(shortToken)}`); const exData = await exRes.json(); if (!exRes.ok || !exData.access_token) return tgBot.sendMessage(m.chat.id, `❌ Long-Lived Token পাওয়া যায়নি: ${exData.error?.message || exRes.status}`); const accRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/me/accounts?fields=id,name,access_token&access_token=${encodeURIComponent(exData.access_token)}`); const accData = await accRes.json(); if (!accRes.ok || !Array.isArray(accData.data)) return tgBot.sendMessage(m.chat.id, `❌ /me/accounts পাওয়া যায়নি: ${accData.error?.message || accRes.status}`); const zevianPage = accData.data.find(p => (p.name || '').toLowerCase().includes('zevian')) || (accData.data.length === 1 ? accData.data[0] : null); if (!zevianPage || !zevianPage.access_token) return tgBot.sendMessage(m.chat.id, `❌ Zevian পেজ পাওয়া যায়নি। পেজসমূহ: ${accData.data.map(p => p.name).join(', ') || 'none'}`); PAGE_TOKEN = zevianPage.access_token; await tgBot.sendMessage(m.chat.id, `✅ *${zevianPage.name}* পেজের Never-Expiring Page Access Token মেমোরিতে সেট হয়েছে!

Render-এ \`FB_PAGE_ACCESS_TOKEN\` হিসেবে নিচের টোকেনটি বসান:

\`${zevianPage.access_token}\``, { parse_mode: 'Markdown' }); } catch (err) { await tgBot.sendMessage(m.chat.id, `❌ Error: ${err.message}`); } }); tgBot.onText(/\/testmeta/, async m => {
    if (!isOwner(m.chat.id)) return;
    tgBot.sendMessage(m.chat.id, '🔍 Meta Graph API ডায়াগনস্টিক টেস্ট চলছে...');
    const diag = await diagnoseMetaApi();
    if (!diag.hasToken) {
      return tgBot.sendMessage(m.chat.id, '❌ FB_PAGE_ACCESS_TOKEN সেট করা নেই!');
    }
    if (!diag.page) {
      return tgBot.sendMessage(m.chat.id, `❌ Token দিয়ে Page এক্সেস করা যাচ্ছে না:\nCode: ${diag.pageErrorCode}\nSubcode: ${diag.pageErrorSubcode || 'N/A'}\nMessage: ${diag.pageError}`);
    }
    const statusLines = [
      `📊 *Meta Graph API Diagnostics*`,
      `📄 Page: *${diag.page.name}*`,
      `🆔 Page ID: \`${diag.page.id}\``,
      `🔑 pages_messaging: ${diag.hasPagesMessaging ? '✅ GRANTED' : '⚠️ NOT GRANTED'}`,
      `📋 Permissions: ${diag.permissions.length ? diag.permissions.join(', ') : 'none'}`,
      `🔔 Webhook Fields: ${diag.subscribedFields.length ? diag.subscribedFields.join(', ') : 'none'}`
    ];
    if (diag.lastGraphError) {
      statusLines.push(`\n⚠️ *Last Graph Error:*`);
      statusLines.push(`Code: ${diag.lastGraphError.code} (Subcode: ${diag.lastGraphError.subcode || 'none'})`);
      statusLines.push(`Category: ${diag.lastGraphError.category}`);
      statusLines.push(`Action: ${diag.lastGraphError.action}`);
    } else {
      statusLines.push('\n✨ No Graph API errors encountered.');
    }
    tgBot.sendMessage(m.chat.id, statusLines.join('\n'), { parse_mode: 'Markdown' });
  });
  tgBot.onText(/\/pending/, m => { if (!isOwner(m.chat.id)) return; const l = Object.values(state.pendingReplies).filter(p => p.status === 'WAITING'); if (!l.length) return tgBot.sendMessage(m.chat.id, '✅ কোনো Pending প্রশ্ন নেই!'); l.forEach(p => tgBot.sendMessage(m.chat.id, `🆔 \`${p.id}\` | 👤 ${p.senderName}\n❓ ${p.question}`, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [[{ text: '✍️ উত্তর দিন', callback_data: `reply:${p.id}` }, { text: '🚫 বাদ দিন', callback_data: `ignore:${p.id}` }]] } })); });
  tgBot.onText(/\/addkb ([\s\S]+)/, (m, match) => { if (!isOwner(m.chat.id)) return; const p = match[1].split('|'); state.kbItems.unshift({ id: `kb-${Date.now()}`, question: (p[0] || '').trim(), answer: (p[1] || p[0] || '').trim() }); tgBot.sendMessage(m.chat.id, '✅ FAQ / Knowledge Base-এ যুক্ত হয়েছে!'); });
  tgBot.onText(/\/setprompt ([\s\S]+)/, (m, match) => { if (!isOwner(m.chat.id)) return; state.config.systemPrompt = match[1].trim(); tgBot.sendMessage(m.chat.id, '✅ System Prompt আপডেট হয়েছে!'); });
  tgBot.onText(/\/ignore (\S+)/, (m, match) => { if (!isOwner(m.chat.id)) return; const pid = match[1].trim(); if (state.pendingReplies[pid]) { state.pendingReplies[pid].status = 'IGNORED'; tgBot.sendMessage(m.chat.id, `🚫 \`${pid}\` ইগনোর হয়েছে।`, { parse_mode: 'Markdown' }); } });
  tgBot.onText(/\/block (\S+)/, (m, match) => { if (!isOwner(m.chat.id)) return; const u = match[1].trim(); if (!state.blockedUsers.includes(u)) state.blockedUsers.push(u); tgBot.sendMessage(m.chat.id, `⛔ \`${u}\` ব্লক হয়েছে।`, { parse_mode: 'Markdown' }); });
  tgBot.onText(/\/unblock (\S+)/, (m, match) => { if (!isOwner(m.chat.id)) return; const u = match[1].trim(); state.blockedUsers = state.blockedUsers.filter(x => x !== u); tgBot.sendMessage(m.chat.id, `✅ \`${u}\` আনব্লক হয়েছে।`, { parse_mode: 'Markdown' }); });
  tgBot.onText(/\/reply (\S+) ([\s\S]+)/, async (m, match) => { if (!isOwner(m.chat.id)) return; const t = match[1].trim(), pid = state.pendingReplies[t] ? t : null, psid = pid ? state.pendingReplies[pid].psid : t; const ok = await sendOwnerReply(psid, match[2].trim(), pid); tgBot.sendMessage(m.chat.id, ok ? '✅ উত্তর সফলভাবে পাঠানো হয়েছে!' : '❌ পাঠানো যায়নি।'); });

  tgBot.on('message', async m => {
    if (!isOwner(m.chat.id) || !m.text || m.text.startsWith('/')) return;
    const txt = m.text.trim();
    if (activeReplyPendingId) {
      const pid = activeReplyPendingId; activeReplyPendingId = null;
      const item = state.pendingReplies[pid];
      if (!item || item.status !== 'WAITING') return tgBot.sendMessage(m.chat.id, '⚠️ এই প্রশ্নটি ইতিমধ্যেই সম্পন্ন।');
      const ok = await sendOwnerReply(item.psid, txt, pid);
      return tgBot.sendMessage(m.chat.id, ok ? `✅ আপনার উত্তর *${item.senderName}*-কে পাঠানো হয়েছে!` : '❌ পাঠানো যায়নি।', { parse_mode: 'Markdown' });
    }
    if (STATUS_CUES.some(c => txt.includes(c))) askStatus(m.chat.id, txt);
  });

  tgBot.on('callback_query', async q => {
    const cid = q.message.chat.id;
    if (!isOwner(cid)) return;
    const d = q.data || '';
    if (d === 'toggle') { state.config.masterActive = !state.config.masterActive; sendMenu(cid); }
    else if (d === 'nudge_toggle') { state.config.idleNudgeEnabled = state.config.idleNudgeEnabled === false; tgBot.sendMessage(cid, state.config.idleNudgeEnabled ? '✅ ভদ্র ফলো-আপ চালু হয়েছে।' : '⏸️ ভদ্র ফলো-আপ বন্ধ হয়েছে।'); sendMenu(cid); }
    else if (d.startsWith('settag:')) {
      const [, psid, kind] = d.split(':');
      const parsed = assistantEngine.parseTagCommand(kind);
      state.contactProfiles[psid] = { ...getContactProfile(psid), ...parsed };
      const effectivePronoun = assistantEngine.resolveEffectivePronoun('', state.contactProfiles[psid]);
      if (state.conversations[psid]) state.conversations[psid].prefs.pronoun = effectivePronoun;
      tgBot.sendMessage(cid, `🏷️ আপডেট হয়েছে: *${state.conversations[psid]?.senderName || psid}*\n• সম্পর্ক: *${parsed.label}*\n• ভাষা: *${effectivePronoun}*`, { parse_mode: 'Markdown' });
    }
    else if (d === 'presence_toggle') { state.ownerPresence = state.ownerPresence === 'online' ? 'offline' : 'online'; if (state.ownerPresence === 'online') { const open = state.ownerTasks.filter(t => t.status === 'OPEN'); open.forEach(t => { t.notifiedAt = Date.now(); }); tgBot.sendMessage(cid, '🟢 আপনি Online। Open Reminder: ' + open.length + '\n' + open.slice(0, 15).map(t => t.id + ' — ' + t.title).join('\n')); } else tgBot.sendMessage(cid, '🌙 আপনি Offline। ZEVIAN ব্যক্তিগত প্রশ্নগুলো ভদ্রভাবে সামলাবে।'); sendMenu(cid); }
    else if (d === 'show_tasks') { const open = state.ownerTasks.filter(t => t.status === 'OPEN'); tgBot.sendMessage(cid, open.length ? open.map(t => t.id + ' — ' + t.senderName + ': ' + t.title).join('\n\n') : 'কোনো Open Reminder নেই।'); }
    else if (d === 'show_help') { sendHelp(cid); }
    else if (d === 'clear_mem') { state.conversations = {}; tgBot.sendMessage(cid, '🧹 সব কনভারসেশন মেমোরি ক্লিয়ার করা হয়েছে।'); }
    else if (d === 'show_st') { const l = getActiveStatuses(); tgBot.sendMessage(cid, l.length ? l.map(s => `📍 ${s.id}: ${s.text} (${s.expiresLabel})`).join('\n') : '📍 কোনো Active Status নেই।'); }
    else if (d === 'show_an') { tgBot.sendMessage(cid, `📊 In: ${state.stats.totalIn} | Out: ${state.stats.totalOut} | Auto-AI: ${state.stats.autoReplied} | Escalated: ${state.stats.escalated} | Owner: ${state.stats.ownerReplied}`); }
    else if (d === 'list_pending') { const l = Object.values(state.pendingReplies).filter(p => p.status === 'WAITING'); tgBot.sendMessage(cid, l.length ? l.map(p => `• ${p.id} (${p.senderName}): ${p.question}`).join('\n') : '✅ কোনো Pending প্রশ্ন নেই।'); }
    else if (d === 'st:cancel') { pendingDraftStatus = null; tgBot.sendMessage(cid, '❌ বাতিল হয়েছে।'); }
    else if (d.startsWith('st:')) { const [, vis, mins] = d.split(':'); if (pendingDraftStatus) { const st = addStatus(pendingDraftStatus, vis, Number(mins)); pendingDraftStatus = null; tgBot.sendMessage(cid, `✅ Status *${st.id}* (${st.visibility}, ${st.expiresLabel}) চালু হয়েছে!\n_"${st.text}"_`, { parse_mode: 'Markdown' }); } }
    else if (d.startsWith('sugg:')) { const [, pid, idx] = d.split(':'); const it = state.pendingReplies[pid]; const ch = it && it.suggestions && it.suggestions[Number(idx)]; if (it && it.status === 'WAITING' && ch) { const ok = await sendOwnerReply(it.psid, ch, pid); tgBot.sendMessage(cid, ok ? `✅ 1-Tap উত্তর *${it.senderName}*-কে পাঠানো হয়েছে:\n_"${ch}"_` : '❌ পাঠানো যায়নি', { parse_mode: 'Markdown' }); } }
    else if (d.startsWith('regen:')) { const pid = d.split(':')[1], it = state.pendingReplies[pid]; if (it && it.status === 'WAITING') { const ai = await analyzeMessage(it.psid, it.question); if (ai && ai.owner_suggestions && ai.owner_suggestions.length) { it.suggestions = ai.owner_suggestions.slice(0, 4); const sugEmoji2 = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];
            const sRow = it.suggestions.map((_, i) => ({ text: `${sugEmoji2[i] || '✅'} পাঠান`, callback_data: `sugg:${pid}:${i}` })); tgBot.sendMessage(cid, `🔄 *নতুন সাজেশন (${pid}):*\n` + it.suggestions.map((s, i) => `${i + 1}. ${s}`).join('\n'), { parse_mode: 'Markdown', reply_markup: { inline_keyboard: [sRow] } }); } } }
    else if (d.startsWith('reply:')) { const pid = d.split(':')[1]; if (state.pendingReplies[pid]?.status === 'WAITING') { activeReplyPendingId = pid; tgBot.sendMessage(cid, `✍️ *${state.pendingReplies[pid].senderName}*-এর প্রশ্নের (${pid}) উত্তর সরাসরি লিখুন:`, { parse_mode: 'Markdown' }); } }
    else if (d.startsWith('ignore:')) { const pid = d.split(':')[1]; if (state.pendingReplies[pid]) { state.pendingReplies[pid].status = 'IGNORED'; tgBot.sendMessage(cid, `🚫 ${pid} ইগনোর হয়েছে।`); } }
    else if (d.startsWith('block:')) { const u = d.split(':')[1]; if (!state.blockedUsers.includes(u)) state.blockedUsers.push(u); tgBot.sendMessage(cid, `⛔ ${u} ব্লক হয়েছে।`); }
    else if (d.startsWith('view:')) { const u = d.split(':')[1], c = state.conversations[u]; tgBot.sendMessage(cid, c ? c.messages.slice(-10).map(m => `[${m.time}] *${m.role}:* ${m.text}`).join('\n') : 'হিস্ট্রি নেই।', { parse_mode: 'Markdown' }); }
    tgBot.answerCallbackQuery(q.id, { text: 'OK' });
  });
}

app.get('/privacy', (req, res) => res.send('<html><body style="font-family:sans-serif;padding:30px"><h2>Privacy Policy</h2><p>This Messenger assistant processes messages solely to provide automated replies and task reminders for the page owner. No data is sold or shared with third parties.</p></body></html>'));
app.get('/terms', (req, res) => res.send('<html><body style="font-family:sans-serif;padding:30px"><h2>Terms of Service</h2><p>By messaging this page, you agree to receive automated and owner-assisted responses.</p></body></html>'));
app.get('/health', (req, res) => res.json({
  ok: true,
  version: '5.1.2',
  persistence: persistence.status(),
  meta: {
    configured: Boolean(PAGE_TOKEN),
    lastGraphError: state.lastGraphError || null
  },
  mode: 'banglish_mirror',
  ownerPresence: state.ownerPresence,
  openTasks: state.ownerTasks.filter(t => t.status === 'OPEN').length,
  taggedContacts: Object.keys(state.contactProfiles).length,
  masterActive: state.config.masterActive,
  geminiOk: Boolean(lastGeminiModel),
  geminiStatus: lastGeminiModel ? 'ready' : (lastGeminiError ? 'error' : 'not_tested'),
  geminiModel: lastGeminiModel,
  geminiTestedAt: lastGeminiTestAt,
  activeStatuses: getActiveStatuses().length,
  pendingCount: Object.values(state.pendingReplies).filter(p => p.status === 'WAITING').length,
  uptime: Math.floor(process.uptime())
}));
app.get('/diagnose/meta', async (req, res) => {
  const diag = await diagnoseMetaApi();
  res.json(diag);
});
app.get('/', (req, res) => res.send(`<html><body style="font-family:sans-serif;background:#070b14;color:#f1f5f9;padding:30px"><h2>🤖 ZEVIAN v5.1.1 Smart Offline Assistant</h2><p>Master: <b>${state.config.masterActive ? 'ACTIVE' : 'PAUSED'}</b> | Gemini: <b>${lastGeminiModel ? 'READY' : (lastGeminiError ? 'ERROR' : 'NOT TESTED')}</b> | Active Statuses: <b>${getActiveStatuses().length}</b></p><p><a style="color:#818cf8" href="/health">/health</a></p></body></html>`));

// Runtime diagnostics enabled in v5.1.1.
const PORT = process.env.PORT || 3000;
const missingRequired = [
  ['FB_APP_SECRET', APP_SECRET],
  ['FB_VERIFY_TOKEN', (process.env.FB_VERIFY_TOKEN || '').trim()],
  ['TELEGRAM_ADMIN_CHAT_ID', ADMIN_CHAT_ID]
].filter(([, value]) => !value).map(([name]) => name);
if (missingRequired.length) {
  console.error('ZEVIAN security configuration missing:', missingRequired.join(', '));
}
async function bootstrap() {
  try {
    const connected = await persistence.init();
    if (connected) {
      const saved = await persistence.load();
      if (saved && typeof saved === 'object') {
        for (const key of Object.keys(state)) {
          if (Object.prototype.hasOwnProperty.call(saved, key)) state[key] = saved[key];
        }
        if (Number(state.config.systemPromptVersion || 0) < 7) {
          state.config.systemPrompt = SMART_ASSISTANT_V7_PROMPT;
          state.config.systemPromptVersion = 7;
          state.config.assistantName = 'ZEVIAN';
          state.config.ownerDisplayName = 'সাফি ভাই';
          if (typeof state.config.idleNudgeEnabled !== 'boolean') state.config.idleNudgeEnabled = true;
          state.kbItems = (state.kbItems || []).filter(item => item && item.id !== 'kb-1');
          if (!state.kbItems.some(item => item && item.id === 'kb-assistant')) {
            state.kbItems.unshift({ id: 'kb-assistant', question: 'তুমি কে?', answer: 'আমি সাফি ভাইয়ের পার্সোনাল অ্যাসিস্ট্যান্ট ZEVIAN। সাফি ভাই ব্যস্ত বা অফলাইনে থাকলে আমি সাহায্য করি এবং জরুরি কথা তাঁকে পৌঁছে দিই।' });
          }
          // Reset legacy untagged conversation pronouns away from accidental 'তুই'
          for (const [psid, conv] of Object.entries(state.conversations || {})) {
            if (conv && conv.prefs) conv.prefs.pronoun = assistantEngine.resolveEffectivePronoun('', getContactProfile(psid));
          }
          console.log('[persistence] Upgraded systemPrompt to v7 respectful Muslim assistant persona');
        }
        console.log('[persistence] Encrypted owner state restored from PostgreSQL');
      } else {
        console.log('[persistence] New encrypted state store initialized');
        await persistence.save(state);
      }
    }
  } catch (error) {
    console.error('[persistence] Initialization failed; running in memory-only mode:', error.message);
  }
  setInterval(() => { persistence.save(state); }, 1500).unref();
  setInterval(() => { runScheduledJobs().catch(error => console.error('[scheduler] Job cycle failed:', error.message)); }, 15000).unref();
  app.listen(PORT, '0.0.0.0', async () => {
    console.log('ZEVIAN v5.1.2 Single Reply Assistant running on port', PORT);
    if (!tgBot) return;
    if (TELEGRAM_WEBHOOK_BASE) {
      const webhookUrl = TELEGRAM_WEBHOOK_BASE + '/telegram/webhook';
      try {
        let webhookReady = false;
        for (let attempt = 1; attempt <= 5 && !webhookReady; attempt += 1) {
          try {
            await tgBot.setWebhook(webhookUrl, { secret_token: TELEGRAM_WEBHOOK_SECRET, drop_pending_updates: false });
            webhookReady = true;
          } catch (error) {
            const conflict = /409 Conflict/.test(String(error && error.message || error));
            if (!conflict || attempt === 5) throw error;
            console.warn('[telegram] Webhook setup conflict; retrying', attempt);
            await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
          }
        }
        if (webhookReady) console.log('[telegram] Webhook mode enabled; long polling disabled');
      } catch (error) { console.error('[telegram] Webhook setup failed:', error.message); }
    } else {
      try { await tgBot.startPolling(); console.log('[telegram] Local polling mode enabled'); }
      catch (error) { console.error('[telegram] Polling start failed:', error.message); }
    }
  });
}
process.on('SIGTERM', async () => {
  try { await persistence.save(state); await persistence.close(); } finally { process.exit(0); }
});
process.on('SIGINT', async () => {
  try { await persistence.save(state); await persistence.close(); } finally { process.exit(0); }
});
if (require.main === module) {
  bootstrap();
}

module.exports = {
  app,
  state,
  classifyGraphError,
  callGraph,
  sendPageReply,
  sendOwnerReply,
  sendPageReplySequence,
  diagnoseMetaApi,
  hasEmoji,
  withEmoji
};
