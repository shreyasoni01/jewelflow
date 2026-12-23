import { GoogleGenAI } from '@google/genai';
import * as AccountingModel from '../models/accountingModel.js';
import { optionalPositiveInt } from '../middleware/validate.js';

export async function getAccounts(_req, res) {
  res.json({ accounts: await AccountingModel.getAccountsWithBalances() });
}

export async function getAccountLedger(req, res) {
  const code = String(req.params.code).trim();
  const branchId = optionalPositiveInt(req.query.branchId);
  const dateFrom = req.query.dateFrom ? String(req.query.dateFrom) : null;
  const dateTo = req.query.dateTo ? String(req.query.dateTo) : null;

  const data = await AccountingModel.getAccountLedger({ code, branchId, dateFrom, dateTo });
  if (!data) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }
  res.json(data);
}

export async function listJournals(req, res) {
  const journals = await AccountingModel.listJournals({
    voucherType: req.query.voucherType,
    branchId: optionalPositiveInt(req.query.branchId),
    dateFrom: req.query.dateFrom,
    dateTo: req.query.dateTo,
  });
  res.json({ journals });
}

export async function createManualJournal(req, res) {
  const { voucherType = 'Journal', branchId, entryDate, narration, lines = [] } = req.body || {};
  if (!narration || !Array.isArray(lines) || lines.length < 2) {
    res.status(400).json({ error: 'Narration and at least 2 balanced account lines are required' });
    return;
  }
  try {
    const created = await AccountingModel.createManualJournal(
      { voucherType, branchId, entryDate, narration, lines },
      req.user
    );
    res.status(201).json(created);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : 'Unbalanced journal entry' });
  }
}

export async function getStatements(_req, res) {
  res.json(await AccountingModel.getFinancialStatements());
}

export async function getGstSummary(req, res) {
  const branchId = optionalPositiveInt(req.query.branchId);
  const dateFrom = req.query.dateFrom ? String(req.query.dateFrom) : null;
  const dateTo = req.query.dateTo ? String(req.query.dateTo) : null;
  res.json(await AccountingModel.getGstSummary({ branchId, dateFrom, dateTo }));
}

export async function getAnalyticsReports(req, res) {
  const branchId = optionalPositiveInt(req.query.branchId);
  const dateFrom = req.query.dateFrom ? String(req.query.dateFrom) : null;
  const dateTo = req.query.dateTo ? String(req.query.dateTo) : null;
  res.json(await AccountingModel.getAnalyticsReports({ branchId, dateFrom, dateTo }));
}

export async function getSchemesAndNonStockReport(req, res) {
  const branchId = optionalPositiveInt(req.query.branchId);
  const customerId = optionalPositiveInt(req.query.customerId);
  const dateFrom = req.query.dateFrom ? String(req.query.dateFrom) : null;
  const dateTo = req.query.dateTo ? String(req.query.dateTo) : null;
  const month = optionalPositiveInt(req.query.month);
  const year = optionalPositiveInt(req.query.year);
  res.json(await AccountingModel.getSchemesAndNonStockReport({ branchId, customerId, dateFrom, dateTo, month, year }));
}

export async function listApprovals(_req, res) {
  res.json({ approvals: await AccountingModel.listApprovals() });
}

export async function decideApproval(req, res) {
  const id = Number(req.params.id);
  const { decision, reason } = req.body || {};
  if (!['Approved', 'Rejected'].includes(decision)) {
    res.status(400).json({ error: 'Decision must be Approved or Rejected' });
    return;
  }
  const updated = await AccountingModel.decideApproval(id, { decision, reason }, req.user);
  if (!updated) {
    res.status(404).json({ error: 'Approval request not found' });
    return;
  }
  res.json(updated);
}

export async function listAuditLogs(req, res) {
  const moduleFilter = req.query.module ? String(req.query.module) : null;
  res.json({ logs: await AccountingModel.listAuditLogs(moduleFilter) });
}

export async function listNotifications(_req, res) {
  res.json(await AccountingModel.listNotifications());
}

export async function markNotificationRead(req, res) {
  await AccountingModel.markNotificationRead(Number(req.params.id));
  res.json({ ok: true });
}

export async function readAllNotifications(_req, res) {
  await AccountingModel.markAllNotificationsRead();
  res.json({ ok: true });
}

export async function smartSearch(req, res) {
  const raw = String(req.query.q || '').trim();
  if (!raw) {
    res.json({ ornaments: [], customers: [], invoices: [], repairs: [], karigars: [], parsedIntent: null });
    return;
  }
  res.json(await AccountingModel.smartSearch(raw));
}

function classifyGeminiError(err) {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown Gemini API error');
  const statusFromErr = Number(err?.status || err?.code || 0);
  const lower = raw.toLowerCase();

  if (
    statusFromErr === 401 ||
    statusFromErr === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('invalid api key')
  ) {
    return {
      status: 502,
      errorCode: 'GEMINI_AUTH_ERROR',
      message: 'Gemini API key is invalid or lacks permission. Please verify GEMINI_API_KEY in server environment secrets.',
    };
  }
  if (statusFromErr === 429 || lower.includes('resource_exhausted') || lower.includes('quota') || lower.includes('rate limit')) {
    return {
      status: 429,
      errorCode: 'GEMINI_QUOTA_EXCEEDED',
      message: 'Gemini API quota or rate limit exceeded. Please wait briefly or verify billing tier for your API key.',
    };
  }
  if (statusFromErr === 404 || lower.includes('not_found') || lower.includes('not found') || lower.includes('unsupported model')) {
    return {
      status: 502,
      errorCode: 'GEMINI_MODEL_UNSUPPORTED',
      message: 'Configured Gemini model is unavailable or unsupported for this API key.',
    };
  }
  if (lower.includes('fetch failed') || lower.includes('econn') || lower.includes('enotfound') || lower.includes('timeout') || lower.includes('network')) {
    return {
      status: 502,
      errorCode: 'GEMINI_NETWORK_ERROR',
      message: 'Network connectivity error while reaching Gemini API. Check internet access and retry.',
    };
  }
  return {
    status: 502,
    errorCode: 'GEMINI_UPSTREAM_ERROR',
    message: raw || 'Unable to reach Gemini AI service right now. Please retry shortly.',
  };
}

export async function aiAssistant(req, res) {
  const { question } = req.body || {};
  const trimmedQuestion = typeof question === 'string' ? question.trim() : '';
  if (!trimmedQuestion) {
    res.status(400).json({ error: 'Question is required' });
    return;
  }
  if (trimmedQuestion.length > 1500) {
    res.status(400).json({ error: 'Question exceeds maximum length of 1500 characters' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.json({
      configured: false,
      answer: null,
      message: 'GEMINI_API_KEY is not configured in environment secrets. Connect your Gemini API key in the Secrets panel to enable natural-language ERP insights over your authorized reports.',
    });
    return;
  }

  try {
    const snapshot = await AccountingModel.getAiSnapshotData();
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const prompt = `You are an authorized read-only Jewellery ERP analyst for Bansi Jewellers. Never propose or execute SQL mutations. Answer concisely in INR (₹) and grams using ONLY this verified ERP snapshot:\n${JSON.stringify(snapshot)}\n\nOwner Question: ${trimmedQuestion}`;

    let response;
    let modelUsed = 'gemini-4-hydrogen';
    try {
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
      });
    } catch (primaryErr) {
      const classified = classifyGeminiError(primaryErr);
      if (classified.errorCode === 'GEMINI_AUTH_ERROR' || classified.errorCode === 'GEMINI_QUOTA_EXCEEDED') {
        throw primaryErr;
      }
      modelUsed = 'gemini-3.5-flash-lite';
      response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: prompt,
      });
    }

    res.json({
      configured: true,
      modelUsed,
      answer: response.text || 'Unable to generate response.',
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    res.status(classified.status).json({
      error: classified.message,
      errorCode: classified.errorCode,
    });
  }
}

export function getIntegrationsStatus(_req, res) {
  res.json({
    channels: [
      {
        id: 'whatsapp',
        name: 'WhatsApp Business Cloud API',
        configured: Boolean(process.env.WHATSAPP_API_TOKEN),
        requiredVars: ['WHATSAPP_API_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
        supportedEvents: ['Invoice PDF Dispatch', 'Repair Ready Alert', 'Scheme Installment Reminder'],
      },
      {
        id: 'email',
        name: 'SMTP / Transactional Email',
        configured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
        requiredVars: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
        supportedEvents: ['Digital Certificate Delivery', 'Monthly Customer Ledger'],
      },
      {
        id: 'sms',
        name: 'DLT SMS Gateway',
        configured: Boolean(process.env.SMS_API_KEY),
        requiredVars: ['SMS_API_KEY', 'SMS_SENDER_ID'],
        supportedEvents: ['Customer Portal OTP', 'Payment Receipt Confirmation'],
      },
      {
        id: 'ai',
        name: 'Gemini AI ERP Analyst',
        configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
        requiredVars: ['GEMINI_API_KEY'],
        supportedEvents: ['Natural-Language Business Q&A over Authorized Reports'],
      },
    ],
  });
}
