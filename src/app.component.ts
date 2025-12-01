import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GeminiService } from './services/gemini.service';

interface ApiKey {
  id: string;
  key: string;
  label: string;
  createdAt: Date;
}

interface Model {
  id: string;
  name: string;
  url: string;
  status: 'Not Deployed' | 'Deploying' | 'Deployed';
  apiKeys: ApiKey[];
  domain?: string;
  isDeploying: boolean;
  // Performance stats
  requests: number;
  errors: number;
  avgLatency: number;
}

type FilterStatus = 'All' | 'Deployed' | 'Not Deployed';
type SnippetType = 'curl' | 'js' | 'python';
type NotificationType = 'success' | 'info' | 'error';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, FormsModule],
})
export class AppComponent {
  private geminiService = inject(GeminiService);

  newModelUrl = signal('https://huggingface.co/mistralai/Mistral-7B-Instruct-v0.2');
  newModelToken = signal('');

  models = signal<Model[]>([
    { id: '1', name: 'google/gemma-7b', url: 'https://huggingface.co/google/gemma-7b', status: 'Not Deployed', isDeploying: false, requests: 0, errors: 0, avgLatency: 0, apiKeys: [] },
    { id: '2', name: 'meta-llama/Llama-2-7b-chat-hf', url: 'https://huggingface.co/meta-llama/Llama-2-7b-chat-hf', status: 'Not Deployed', isDeploying: false, requests: 0, errors: 0, avgLatency: 0, apiKeys: [] },
  ]);

  isDownloading = signal(false);
  
  testModel = signal<Model | null>(null);
  testApiKeyInput = signal('');
  testPrompt = signal('Write a short story about a robot who discovers music.');
  isTesting = signal(false);
  testOutput = signal('');
  testError = signal('');
  generalError = signal('');

  // Search and Filter
  searchTerm = signal('');
  filterStatus = signal<FilterStatus>('All');
  
  // Usage Snippets
  usageModelId = signal<string | null>(null);
  activeSnippetTab = signal<SnippetType>('curl');
  
  // --- New Signals for enhanced API Key Management ---
  addingApiKeyForModelId = signal<string | null>(null);
  newApiKeyLabel = signal('');
  apiKeyError = signal('');

  keyToRevoke = signal<{ modelId: string; keyId: string; keyLabel: string } | null>(null);
  notification = signal<{ type: NotificationType; message: string } | null>(null);

  filteredModels = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const status = this.filterStatus();
    return this.models().filter(model => {
      const nameMatch = model.name.toLowerCase().includes(term);
      const statusMatch = status === 'All' || model.status === status;
      return nameMatch && statusMatch;
    });
  });

  addModel() {
    this.generalError.set('');
    const url = this.newModelUrl();
    if (!this.isValidHuggingFaceUrl(url)) {
      this.generalError.set('Invalid Hugging Face model URL. It should be like "https://huggingface.co/org/model".');
      return;
    }

    const modelName = url.replace('https://huggingface.co/', '');
    if (this.models().some(m => m.name === modelName)) {
      this.generalError.set('This model has already been added.');
      return;
    }
    
    this.isDownloading.set(true);
    setTimeout(() => {
      const newModel: Model = {
        id: crypto.randomUUID(),
        name: modelName,
        url: url,
        status: 'Not Deployed',
        isDeploying: false,
        requests: 0,
        errors: 0,
        avgLatency: 0,
        apiKeys: [],
      };
      this.models.update(currentModels => [...currentModels, newModel]);
      this.newModelUrl.set('');
      this.newModelToken.set('');
      this.isDownloading.set(false);
    }, 1500);
  }

  deployModel(modelToDeploy: Model) {
    this.models.update(models =>
      models.map(m =>
        m.id === modelToDeploy.id ? { ...m, status: 'Deploying', isDeploying: true } : m
      )
    );

    setTimeout(() => {
      this.models.update(models =>
        models.map(m =>
          m.id === modelToDeploy.id ? { 
            ...m, 
            status: 'Deployed', 
            isDeploying: false, 
            apiKeys: [{
              id: crypto.randomUUID(),
              key: `sk-${crypto.randomUUID()}`,
              label: 'Initial Key',
              createdAt: new Date(),
            }],
            domain: `https://${m.name.split('/')[1]}.ai-api.dev`,
            requests: 0,
            errors: 0,
            avgLatency: 0,
          } : m
        )
      );
    }, 2500);
  }

  undeployModel(modelToUndeploy: Model) {
     this.models.update(models =>
      models.map(m =>
        m.id === modelToUndeploy.id ? { 
          ...m, 
          status: 'Not Deployed', 
          apiKeys: [],
          domain: undefined,
          requests: 0,
          errors: 0,
          avgLatency: 0,
        } : m
      )
    );
    if(this.usageModelId() === modelToUndeploy.id) {
        this.usageModelId.set(null);
    }
  }

  deleteModel(modelId: string) {
    if (confirm('Are you sure you want to delete this model? This action cannot be undone.')) {
      this.models.update(models => models.filter(m => m.id !== modelId));
    }
  }
  
  // --- Enhanced API Key Management Methods ---

  startAddApiKey(modelId: string) {
    this.addingApiKeyForModelId.set(modelId);
    this.newApiKeyLabel.set('');
    this.apiKeyError.set('');
  }

  cancelAddApiKey() {
    this.addingApiKeyForModelId.set(null);
    this.apiKeyError.set('');
  }

  confirmAddApiKey() {
    const modelId = this.addingApiKeyForModelId();
    const label = this.newApiKeyLabel().trim();

    if (!label) {
      this.apiKeyError.set('Label cannot be empty.');
      return;
    }
    if (!modelId) return;

    this.models.update(models =>
      models.map(m => {
        if (m.id === modelId) {
          const newKey: ApiKey = {
            id: crypto.randomUUID(),
            key: `sk-${crypto.randomUUID()}`,
            label,
            createdAt: new Date(),
          };
          return { ...m, apiKeys: [...m.apiKeys, newKey] };
        }
        return m;
      })
    );
    this.addingApiKeyForModelId.set(null);
    this.showNotification('success', `API Key "${label}" created successfully.`);
  }

  startRevokeApiKey(modelId: string, keyId: string, keyLabel: string) {
    this.keyToRevoke.set({ modelId, keyId, keyLabel });
  }

  cancelRevokeApiKey() {
    this.keyToRevoke.set(null);
  }

  confirmRevokeApiKey() {
    const revocationInfo = this.keyToRevoke();
    if (!revocationInfo) return;

    let keyWasRevoked = false;

    this.models.update(models =>
      models.map(m => {
        if (m.id === revocationInfo.modelId) {
          if (m.apiKeys.length === 1) {
            this.showNotification('error', 'You cannot revoke the last API key. To remove all keys, undeploy the model first.');
            return m;
          }
          keyWasRevoked = true;
          return { ...m, apiKeys: m.apiKeys.filter(key => key.id !== revocationInfo.keyId) };
        }
        return m;
      })
    );

    if (keyWasRevoked) {
      this.showNotification('info', `API Key "${revocationInfo.keyLabel}" has been revoked.`);
    }

    this.keyToRevoke.set(null);
  }

  showNotification(type: NotificationType, message: string, duration: number = 4000) {
    this.notification.set({ type, message });
    setTimeout(() => this.dismissNotification(), duration);
  }

  dismissNotification() {
    this.notification.set(null);
  }
  
  selectTestModel(model: Model) {
    this.testModel.set(model);
    this.testApiKeyInput.set('');
    this.testOutput.set('');
    this.testError.set('');
  }

  closeTestPanel() {
    this.testModel.set(null);
  }

  async runTest() {
    this.testError.set('');
    const model = this.testModel();
    if (!model || !this.testPrompt() || !this.testApiKeyInput()) {
        this.testError.set('Please select a model, provide an API key and a prompt.');
        return;
    }
    
    const isValidKey = model.apiKeys.some(k => k.key === this.testApiKeyInput());
    if (!isValidKey) {
        this.testError.set('The provided API key is incorrect or has been revoked for this model.');
        return;
    }

    this.isTesting.set(true);
    this.testOutput.set('');
    const startTime = performance.now();

    try {
        if (Math.random() < 0.1) { // 10% chance to simulate an error
          throw new Error("Simulated API error: Request timed out.");
        }
        const response = await this.geminiService.generateMockResponse(model.name, this.testPrompt());
        this.testOutput.set(response);
        this.updateModelStats(model.id, performance.now() - startTime, false);
    } catch (e) {
        console.error(e);
        const errorMessage = e instanceof Error ? e.message : 'Failed to get a response from the AI model.';
        this.testError.set(errorMessage);
        this.updateModelStats(model.id, performance.now() - startTime, true);
    } finally {
        this.isTesting.set(false);
    }
  }

  updateModelStats(modelId: string, latency: number, isError: boolean) {
    this.models.update(models =>
      models.map(m => {
        if (m.id === modelId) {
          const newRequests = m.requests + 1;
          const newErrors = isError ? m.errors + 1 : m.errors;
          const newAvgLatency = ((m.avgLatency * m.requests) + latency) / newRequests;
          return {
            ...m,
            requests: newRequests,
            errors: newErrors,
            avgLatency: newAvgLatency,
          };
        }
        return m;
      })
    );
  }

  isValidHuggingFaceUrl(url: string): boolean {
    const pattern = /^https:\/\/huggingface\.co\/[a-zA-Z0-9\-_]+\/[a-zA-Z0-9\-_.]+$/;
    return pattern.test(url);
  }
  
  copyToClipboard(text: string | undefined) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      this.showNotification('success', 'Copied to clipboard!', 2000);
    });
  }

  updateSearchTerm(event: Event) {
    const input = event.target as HTMLInputElement;
    this.searchTerm.set(input.value);
  }

  setFilterStatus(status: FilterStatus) {
    this.filterStatus.set(status);
  }

  toggleUsage(modelId: string) {
    if (this.usageModelId() === modelId) {
      this.usageModelId.set(null);
    } else {
      this.usageModelId.set(modelId);
      this.activeSnippetTab.set('curl');
    }
  }

  setSnippetTab(tab: SnippetType) {
    this.activeSnippetTab.set(tab);
  }
}