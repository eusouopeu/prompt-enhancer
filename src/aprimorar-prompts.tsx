import { Form, ActionPanel, Action, showToast, Toast, useNavigation, Detail, getPreferenceValues } from "@raycast/api";
import { useState } from "react";

// Definição das preferências
interface Preferences {
  anthropicApiKey: string;
}

// Tela de Resultados (Detail View)
function EnhancedPromptDetail({ originalPrompt, enhancedPrompt, recommendation }: { originalPrompt: string, enhancedPrompt: string, recommendation: string }) {
  const markdown = `
## ✨ Prompt Aprimorado
${enhancedPrompt}

---

## 🤖 Recomendação de IA e Configuração
${recommendation}

---
*Prompt Original:*
> ${originalPrompt}
`;

  return (
    <Detail
      markdown={markdown}
      navigationTitle="Prompt Aprimorado"
      actions={
        <ActionPanel>
          {/* A primeira ação é ativada pela tecla Enter */}
          <Action.CopyToClipboard 
            title="Copiar Prompt Aprimorado" 
            content={enhancedPrompt} 
            shortcut={{ modifiers: [], key: "enter" }}
          />
          <Action.CopyToClipboard 
            title="Copiar Recomendação" 
            content={recommendation} 
            shortcut={{ modifiers: ["cmd"], key: "c" }}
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
          model: "claude-3-5-sonnet-latest", // Sonnet 3.5
          max_tokens: 2048,
          // Sistema configurado para retornar tags XML precisas para facilitarmos o parse no código
          system: `Você é um Engenheiro de Prompts especialista. O usuário lhe enviará um prompt básico ou uma ideia. 
          Sua tarefa é realizar duas coisas:
          1. Escrever uma versão amplamente aprimorada, detalhada e estruturada do prompt, pronta para uso.
          2. Sugerir qual modelo de IA e qual configuração o usuário deve utilizar para executar esse novo prompt (ex: DeepSeek, Gemini Flash com raciocínio padrão, Gemini Pro com raciocínio estendido, Haiku, Sonnet esforço médio, Opus esforço baixo, GPT-4o, Perplexity, etc.) e explicar brevemente o porquê.
          
          Você deve responder ESTRITAMENTE no seguinte formato, sem texto fora das tags:
          <enhanced_prompt>
          [Seu prompt aprimorado aqui]
          </enhanced_prompt>
          <recommendation>
          [Sua sugestão de IA e configuração aqui]
          </recommendation>`,
          messages: [
            { role: "user", content: values.prompt }
          ],
        }),
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`Erro na API (${response.status}): ${errorData}`);
      }

      const data = await response.json() as any;
      const responseText = data.content[0].text;

      // Extração dos dados usando Regex para capturar o conteúdo dentro das tags XML
      const promptMatch = responseText.match(/<enhanced_prompt>([\s\S]*?)<\/enhanced_prompt>/);
      const recMatch = responseText.match(/<recommendation>([\s\S]*?)<\/recommendation>/);

      const enhancedPrompt = promptMatch ? promptMatch[1].trim() : "Não foi possível extrair o prompt aprimorado.";
      const recommendation = recMatch ? recMatch[1].trim() : "Não foi possível extrair a recomendação.";

      toast.style = Toast.Style.Success;
      toast.title = "Prompt aprimorado com sucesso!";

      // Navega para a tela de detalhes com os resultados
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