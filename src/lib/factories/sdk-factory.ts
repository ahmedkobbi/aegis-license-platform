/**
 * SDK Generator Factory — 6 language implementations.
 * Open/Closed: new languages register without editing existing code.
 */

import { Factory, IFactoryProvider } from '../factory';

export interface SdkConfig { endpoints: string[]; scopes: string[]; packageName?: string; sdkName?: string }
export interface ISdkGenerator extends IFactoryProvider { generate(version: string, config: SdkConfig): string }

class TypeScriptGenerator implements ISdkGenerator {
  readonly key = 'typescript'; readonly name = 'TypeScript'; readonly moduleKey = 'sdk-generation';
  generate(v: string, c: SdkConfig) { return `// Aegis SDK TypeScript v${v}\nexport class AegisClient {\n  constructor(private config: { apiKey: string; baseUrl?: string }) {}\n  async activate(k: string, f: string, m: any) { /* ${c.endpoints[0] ?? ''} */ }\n}`; }
}
class PythonGenerator implements ISdkGenerator {
  readonly key = 'python'; readonly name = 'Python'; readonly moduleKey = 'sdk-generation';
  generate(v: string, c: SdkConfig) { return `# Aegis SDK Python v${v}\nclass AegisClient:\n    def __init__(self, api_key, base_url="https://api.aegis-demo.io"):\n        self.api_key = api_key\n`; }
}
class GoGenerator implements ISdkGenerator {
  readonly key = 'go'; readonly name = 'Go'; readonly moduleKey = 'sdk-generation';
  generate(v: string, c: SdkConfig) { return `// Aegis SDK Go v${v}\npackage aegis\ntype Client struct { APIKey string }\n`; }
}
class RustGenerator implements ISdkGenerator {
  readonly key = 'rust'; readonly name = 'Rust'; readonly moduleKey = 'sdk-generation';
  generate(v: string, c: SdkConfig) { return `// Aegis SDK Rust v${v}\npub struct AegisClient { api_key: String }\n`; }
}
class JavaGenerator implements ISdkGenerator {
  readonly key = 'java'; readonly name = 'Java'; readonly moduleKey = 'sdk-generation';
  generate(v: string, c: SdkConfig) { return `// Aegis SDK Java v${v}\npackage io.aegis.sdk;\npublic class AegisClient { private String apiKey; }\n`; }
}
class CSharpGenerator implements ISdkGenerator {
  readonly key = 'csharp'; readonly name = 'C#'; readonly moduleKey = 'sdk-generation';
  generate(v: string, c: SdkConfig) { return `// Aegis SDK C# v${v}\nnamespace Aegis.Sdk;\npublic class AegisClient { private string _apiKey; }\n`; }
}

export const sdkFactory = new Factory<ISdkGenerator>('sdk-generator')
  .register('typescript', () => new TypeScriptGenerator(), true)
  .register('python', () => new PythonGenerator())
  .register('go', () => new GoGenerator())
  .register('rust', () => new RustGenerator())
  .register('java', () => new JavaGenerator())
  .register('csharp', () => new CSharpGenerator());
