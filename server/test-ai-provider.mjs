import { config } from "./src/config/env.js";

async function testAI() {
  console.log("Provider:", config.aiProvider);
  console.log("Model:", config.aiModel);
  console.log("API key configured:", Boolean(config.aiApiKey));

  if (!config.aiApiKey) {
    console.error("AI_API_KEY is missing.");
    process.exitCode = 1;
    return;
  }

  try {
    const response = await fetch(
      `${config.aiBaseUrl.replace(/\/$/, "")}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.aiApiKey}`
        },
        body: JSON.stringify({
          model: config.aiModel,
          messages: [
            {
              role: "user",
              content: 'Return exactly this JSON: {"success":true}'
            }
          ],
          response_format: { type: "json_object" },
          max_tokens: 40
        }),
        signal: AbortSignal.timeout(config.aiTimeoutMs)
      }
    );

    const raw = await response.text();

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }

    console.log("HTTP status:", response.status);

    if (!response.ok) {
      console.error(
        "Provider error:",
        data?.error?.message || raw.slice(0, 500)
      );
      console.error("Error code:", data?.error?.code || "UNKNOWN");
      console.error("Error type:", data?.error?.type || "UNKNOWN");
      process.exitCode = 1;
      return;
    }

    console.log("AI CONNECTION SUCCESSFUL!");
    console.log(
      "AI response:",
      data?.choices?.[0]?.message?.content || "Empty response"
    );
  } catch (error) {
    console.error("Connection failed:", error.message);
    process.exitCode = 1;
  }
}

await testAI();
