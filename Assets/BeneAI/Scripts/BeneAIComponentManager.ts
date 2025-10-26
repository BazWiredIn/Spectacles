import { BeneAICameraCapture } from "./BeneAICameraCapture";
import { BeneAISpeechRecognition } from "./BeneAISpeechRecognition";
import { BeneAIWebSocketClient } from "./BeneAIWebSocketClient";

/**
 * BeneAI Component Manager
 *
 * Singleton manager that holds references to all BeneAI components.
 * Components register themselves here in their onAwake() method.
 * BeneAIController accesses components through this manager.
 */
class ComponentManager {
    private static instance: ComponentManager | null = null;

    // Component references
    public cameraCapture: BeneAICameraCapture | null = null;
    public speechRecognition: BeneAISpeechRecognition | null = null;
    public webSocketClient: BeneAIWebSocketClient | null = null;

    // Private constructor for singleton
    private constructor() {
        // Empty
    }

    /**
     * Get singleton instance
     */
    public static getInstance(): ComponentManager {
        if (!ComponentManager.instance) {
            ComponentManager.instance = new ComponentManager();
        }
        return ComponentManager.instance;
    }

    /**
     * Check if all required components are registered
     */
    public allComponentsReady(): boolean {
        return (
            this.cameraCapture !== null &&
            this.speechRecognition !== null &&
            this.webSocketClient !== null
        );
    }

    /**
     * Reset all component references (useful for testing)
     */
    public reset(): void {
        this.cameraCapture = null;
        this.speechRecognition = null;
        this.webSocketClient = null;
    }
}

// Export singleton instance
export const BeneAIComponents = ComponentManager.getInstance();
