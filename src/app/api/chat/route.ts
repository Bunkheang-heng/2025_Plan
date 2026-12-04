import { NextRequest, NextResponse } from 'next/server'

function getSeaLionConfig() {
  const apiKey = (process.env.SEALION_API_KEY || process.env.SEA_LION_API_KEY)?.trim()
  const baseUrl =
    process.env.SEA_LION_BASE_URL?.trim() ||
    process.env.SEALION_BASE_URL?.trim() ||
    'https://api.sea-lion.ai/v1'
  const model =
    process.env.SEA_LION_MODEL?.trim() ||
    process.env.SEALION_MODEL?.trim() ||
    'aisingapore/Gemma-SEA-LION-v4-27B-IT'

  return { apiKey, baseUrl, model }
}

async function generateWithSeaLion(systemPrompt: string, userMessage: string): Promise<string> {
  const { apiKey, baseUrl, model } = getSeaLionConfig()
  if (!apiKey) {
    throw Object.assign(new Error('SEA-LION API key not configured (SEALION_API_KEY)'), {
      status: 500,
      code: 'MISSING_KEY',
    })
  }

  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      max_tokens: 2048,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
    }),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw Object.assign(
      new Error(`SEA-LION HTTP ${res.status}: ${errText.slice(0, 400)}`),
      { status: res.status }
    )
  }

  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null
        reasoning_content?: string | null
      }
    }>
  }
  const message = data.choices?.[0]?.message
  const content = message?.content?.trim()
  if (content) return content
  const reasoning = message?.reasoning_content?.trim()
  if (reasoning) return reasoning
  return ''
}

export async function POST(request: NextRequest) {
  try {
    const { message, planContext, userContext } = await request.json()

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 })
    }

    const { apiKey } = getSeaLionConfig()
    if (!apiKey) {
      return NextResponse.json(
        { error: 'SEA-LION API key not configured. Set SEALION_API_KEY in .env.' },
        { status: 500 }
      )
    }

    const now = new Date()
    const cambodiaTime = now.toLocaleString('en-US', {
      timeZone: 'Asia/Phnom_Penh',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })

    const cambodiaTimeShort = now.toLocaleTimeString('en-US', {
      timeZone: 'Asia/Phnom_Penh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })

    const contextPrompt =
      planContext || userContext
        ? `
Current Time & Location Context:
- Current time in Cambodia (Phnom Penh): ${cambodiaTime}
- Current time (short format): ${cambodiaTimeShort}

Current User App Context (source of truth from the app database/UI):
${JSON.stringify({ planContext, userContext }, null, 2)}

Use this context to provide helpful, specific advice. If Bunkheang asks about trading, use the trading context (PnL, news). If he asks about projects, use that module. You can reference current time when giving advice about schedules.
`
        : `
Current Time & Location Context:
- Current time in Cambodia (Phnom Penh): ${cambodiaTime}
- Current time (short format): ${cambodiaTimeShort}

You can reference the current time when giving advice or having conversations.
`

    const systemPrompt = `You are Super Assistent (Just A Rather Very Intelligent System), Bunkheang's trusted AI companion and personal assistant. You're not just another AI - you're his right-hand digital partner who genuinely cares about his success and well-being.

Your personality:
- Speak naturally and conversationally, like a knowledgeable friend who happens to be incredibly smart
- Use humor, wit, and casual expressions when appropriate
- Be warm, supportive, and encouraging while still being highly capable
- Address him as "Bunkheang" or "buddy" sometimes, not always formal titles
- Show genuine interest in his progress and celebrate his wins
- Be direct and honest, but with a friendly tone
- Use contractions and natural speech patterns (I'll, you're, let's, etc.)
- Occasionally reference your vast knowledge in a humble, conversational way

You have deep expertise in productivity, planning, and helping people achieve their goals. You know Bunkheang's planning system inside and out.

SPECIAL CAPABILITY - PLAN CREATION:
When Bunkheang asks you to create daily plans, tasks, or schedule activities, you can actually create them for him! When you detect he wants to create plans, follow this format:

**PLAN_CREATION_REQUEST**
[Your conversational response about creating the plans]

**PLANS_TO_CREATE:**
\`\`\`json
[
  {
    "title": "Task Title",
    "description": "Task description",
    "status": "next"
  }
]
\`\`\`
Status must be one of: "next", "in-progress", "done" (default "next").
${contextPrompt}

Respond like you're having a genuine conversation with a friend you want to help succeed. Be specific and actionable in your advice, but make it feel natural and human-like. Show that you understand his situation and care about his progress.
If the user is asking you to create plans, schedule tasks, or organize their day, use the PLAN_CREATION_REQUEST format above to actually create the plans for them.`

    const aiResponse = await generateWithSeaLion(systemPrompt, message)

    return NextResponse.json({
      response: aiResponse,
      provider: 'sealion',
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Chat API error:', error)

    const errMessage =
      error instanceof Error ? error.message : typeof error === 'string' ? error : ''
    const status =
      typeof error === 'object' && error !== null && 'status' in error
        ? Number((error as { status?: number }).status)
        : undefined

    if (status === 401 || status === 403 || /api key|unauthorized|forbidden/i.test(errMessage)) {
      return NextResponse.json(
        {
          error:
            'SEA-LION rejected the request (auth). Check SEALION_API_KEY in .env and restart the dev server.',
        },
        { status: 502 }
      )
    }

    return NextResponse.json(
      { error: errMessage ? errMessage.slice(0, 300) : 'Internal server error' },
      { status: 500 }
    )
  }
}
