import { Form, ActionPanel, Action, showToast, Toast, useNavigation, Detail, getPreferenceValues, showHUD, Color } from "@raycast/api";
import { useState } from "react";
import { exec } from "child_process";

// Definição das preferências
interface Preferences {
  anthropicApiKey: string;
}

// Mapeamento de palavras-chave para nome do app no macOS
const AI_APPS: { keywords: string[]; appName: string; label: string }[] = [
  { keywords: ["claude", "haiku", "sonnet", "opus"], appName: "Claude", label: "Abrir no Claude" },
  { keywords: ["chatgpt", "gpt", "openai"], appName: "ChatGPT", label: "Abrir no ChatGPT" },
  { keywords: ["gemini"], appName: "Gemini", label: "Abrir no Gemini" },
  { keywords: ["deepseek"], appName: "DeepSeek", label: "Abrir no DeepSeek" },
  { keywords: ["perplexity"], appName: "Perplexity", label: "Abrir no Perplexity" },
];

function detectApp(recommendation: string): { appName: string; label: string } | null {
  const lower = recommendation.toLowerCase();
  for (const ai of AI_APPS) {
    if (ai.keywords.some((kw) => lower.includes(kw))) {
      return { appName: ai.appName, label: ai.label };
    }
  }
  return null;
}

function openApp(appName: string) {
  exec(`open -a "${appName}"`, (err) => {
    if (err) {
      showHUD(`App "${appName}" não encontrado no Mac`);
    }
  });
}

// Tela de Resultados (Detail View)
function EnhancedPromptDetail({
  originalPrompt,
  enhancedPrompt,
  recommendation,
}: {
  originalPrompt: string;
  enhancedPrompt: string;
  recommendation: string;
}) {
  const detectedApp = detectApp(recommendation);

  const markdown = `
## ✨ Prompt Aprimorado

${enhancedPrompt}

---

*Prompt Original:*
> ${originalPrompt}
`;

  return (
    <Detail
      markdown={markdown}
      navigationTitle="Prompt Aprimorado"
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.TagList title="🤖 Usar com">
            <Detail.Metadata.TagList.Item text={recommendation} color={Color.Yellow} />
          </Detail.Metadata.TagList>
          <Detail.Metadata.Separator />
          <Detail.Metadata.Label title="⌘O" text={detectedApp ? detectedApp.label : "App não detectado"} />
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          <Action.CopyToClipboard
            title="Copiar Prompt Aprimorado"
            content={enhancedPrompt}
            shortcut={{ modifiers: [], key: "return" }}
          />
          {detectedApp && (
            <Action
              title={detectedApp.label}
              icon={{ fileIcon: `/Applications/${detectedApp.appName}.app` }}
              shortcut={{ modifiers: ["cmd"], key: "o" }}
              onAction={() => openApp(detectedApp.appName)}
            />
          )}
          <Action.CopyToClipboard
            title="Copiar Recomendação"
            content={recommendation}
            shortcut={{ modifiers: ["cmd"], key: "r" }}
          />
        </ActionPanel>
      }
    />
  );
}

// Tela Inicial de Entrada (Form View)
export default function Command() {
  const [isLoading, setIsLoading] = useState(false);
  const { push } = useNavigation();
  const preferences = getPreferenceValues<Preferences>();

  const handleSubmit = async (values: { prompt: string }) => {
    if (!values.prompt.trim()) {
      await showToast({ style: Toast.Style.Failure, title: "Erro", message: "O prompt não pode estar vazio." });
      return;
    }

    setIsLoading(true);
    const toast = await showToast({ style: Toast.Style.Animated, title: "Analisando e aprimorando prompt..." });

    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": preferences.anthropicApiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-5",
          max_tokens: 2048,
          system: `Você é um Engenheiro de Prompts especialista. O usuário lhe enviará um prompt básico ou uma ideia.
          Sua tarefa é realizar duas coisas:
          1. Escrever uma versão amplamente aprimorada, detalhada e estruturada do prompt, pronta para uso.
          2. Indicar APENAS o nome do modelo de IA e a configuração recomendada para executar esse prompt, sem nenhuma justificativa ou explicação. Exemplos de formato: "DeepSeek R2 — raciocínio padrão", "Gemini 2.5 Pro — raciocínio estendido", "Claude Sonnet — esforço médio", "ChatGPT o3 — padrão", "Perplexity — busca profunda".

          Você deve responder ESTRITAMENTE no seguinte formato, sem texto fora das tags:
          <enhanced_prompt>
          [Seu prompt aprimorado aqui]
          </enhanced_prompt>
          <recommendation>
          [Somente o nome do modelo e configuração, sem justificativa]
          </recommendation>`,
          messages: [{ role: "user", content: values.prompt }],
        }),
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`Erro na API (${response.status}): ${errorData}`);
      }

      const data = (await response.json()) as any;
      const responseText = data.content[0].text;

      const promptMatch = responseText.match(/<enhanced_prompt>([\s\S]*?)<\/enhanced_prompt>/);
      const recMatch = responseText.match(/<recommendation>([\s\S]*?)<\/recommendation>/);

      const enhancedPrompt = promptMatch ? promptMatch[1].trim() : "Não foi possível extrair o prompt aprimorado.";
      const recommendation = recMatch ? recMatch[1].trim() : "Não foi possível extrair a recomendação.";

      toast.style = Toast.Style.Success;
      toast.title = "Prompt aprimorado com sucesso!";

      push(
        <EnhancedPromptDetail
          originalPrompt={values.prompt}
          enhancedPrompt={enhancedPrompt}
          recommendation={recommendation}
        />
      );
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Erro ao processar o prompt";
      toast.message = String(error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Form
      isLoading={isLoading}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Aprimorar Prompt" onSubmit={handleSubmit} />
        </ActionPanel>
      }
    >
      <Form.TextArea
        id="prompt"
        title="Seu Prompt"
        placeholder="Descreva o que você deseja que a IA faça de forma resumida..."
        enableMarkdown={false}
      />
    </Form>
  );
}
