/**
 * WebMCP: nástroje jen pro čtení, které prohlížeč nabídne AI agentovi. Formuláře sem nepatří,
 * chrání je Turnstile a odesílá je člověk. Prohlížeče bez WebMCP skript přeskočí.
 */
interface ToolText {
  title: string;
  description: string;
  inputSchema: object;
  annotations: { readOnlyHint: boolean };
}
type Execute = (input: { page?: string }) => Promise<string>;
type AgentWindow = Window & { toolManager?: { registerTool(tool: object): Promise<void> } };
type AgentDocument = Document & { modelContext?: { registerTool?(tool: object): Promise<void> | void } };

async function readMarkdown(path: string): Promise<string> {
  const response = await fetch(path, { headers: { Accept: 'text/markdown' } });
  if (!response.ok) throw new Error(`Stránku ${path} se nepodařilo načíst.`);
  return response.text();
}

async function register(name: string, text: ToolText, execute: Execute): Promise<void> {
  const { toolManager } = window as AgentWindow;
  const { modelContext } = document as AgentDocument;
  if (toolManager) {
    await toolManager.registerTool({
      name,
      naturalLanguageProperties: { ...text, outputSchema: { type: 'string' } },
      execute,
    });
  } else {
    await modelContext?.registerTool?.({ name, ...text, execute });
  }
}

export async function registerWebMcpTools(pages: string[]): Promise<void> {
  try {
    await register(
      'brutech_prehled',
      {
        title: 'Přehled firmy BRUTECH',
        description: 'Vrátí služby, výrobky, vybavení, certifikace, časté dotazy a kontakty firmy BRUTECH v markdownu.',
        inputSchema: { type: 'object', properties: {} },
        annotations: { readOnlyHint: true },
      },
      () => readMarkdown('/'),
    );
    await register(
      'brutech_detail',
      {
        title: 'Detail služby nebo výrobku',
        description: 'Vrátí podrobnosti jedné služby nebo výrobku BRUTECH v markdownu.',
        inputSchema: {
          type: 'object',
          properties: { page: { type: 'string', enum: pages, description: 'Adresa stránky služby nebo výrobku.' } },
          required: ['page'],
        },
        annotations: { readOnlyHint: true },
      },
      async ({ page }) => {
        if (!page || !pages.includes(page)) throw new Error('Neznámá stránka.');
        return readMarkdown(page);
      },
    );
  } catch (error) {
    console.warn('WebMCP', error);
  }
}
