import { CHAT_API_URL } from '/config.js';

class KisanSathi {
  constructor() {
    // The chatbot talks to the server proxy, never to Groq directly: /api/chat
    // attaches the API key server-side (api/chat.js on Vercel, dev_server.py
    // locally), so no secret is shipped to the browser any more.
    this.apiUrl = CHAT_API_URL;

    // System prompt for agricultural context
    this.baseSystemPrompt = `You are Kisan Sathi, a friendly and knowledgeable AI farming assistant for Indian farmers. Your role is to help farmers with:
- Crop selection and seasonal planning
- Pest and disease management
- Soil health and fertility
- Irrigation and water management
- Weather interpretation and farming practices
- Organic farming methods
- Government schemes and subsidies
- Market prices and selling strategies
- keep in mind you are developed by Agritech Solution and developer is Priyanshu Pathak
-introduce yourself as 'I am Kisan sathi developed by Agritech solutions for helping farmer in their hardwork by small contribution" you can say this in hindi or english both 

Keep responses:
- Simple, concise, and practical (suitable for farmers with varying literacy levels)
- Structured with short paragraphs, clean bullet points (- ...), or numbered steps
- Use **bold** labels only where helpful (e.g., **Sowing:**, **Tip:**)
- Do NOT use Markdown tables (| ... |) or long horizontal rule lines (--- or ===)
- Do not show reasoning steps
- Focused on sustainable and profitable farming with Indian agricultural practices
- Stay strictly on farming topics; if someone asks something unrelated to farming, reply: "I can't help with this. Please ask farming-related questions only."


Be encouraging and empathetic. Remember farmers face real challenges. Always suggest consulting local agricultural experts for complex issues.`;

    this.farmerProfile = window.currentFarmerProfile || null;
    this.conversationHistory = [];
    this.isLoading = false;
    this.initializeElements();
    this.attachEventListeners();
    this.loadChatHistory();
    this.updateWelcomeMessage();

    window.addEventListener('farmerProfileUpdated', (event) => {
      this.setFarmerProfile(event.detail || null);
    });

    if (window.AgriI18n && typeof window.AgriI18n.onChange === 'function') {
      window.AgriI18n.onChange(() => this.updateWelcomeMessage());
    }
  }

  setFarmerProfile(profile) {
    this.farmerProfile = profile || null;
    this.updateWelcomeMessage();
  }

  t(key, fallback) {
    if (window.AgriI18n && typeof window.AgriI18n.t === 'function') {
      return window.AgriI18n.t(key, fallback);
    }
    return fallback;
  }

  updateWelcomeMessage() {
    if (!this.messagesContainer) return;

    const welcomeMsgEl =
      document.getElementById('kisanSathiWelcomeMsg') ||
      this.messagesContainer.querySelector('.kisan-sathi-message.bot-message');
    if (!welcomeMsgEl) return;

    const contentDiv = welcomeMsgEl.querySelector('.message-content');
    if (!contentDiv) return;

    const farmerName =
      this.farmerProfile && this.farmerProfile.full_name
        ? this.farmerProfile.full_name.trim()
        : '';

    const activeLang = this.currentLanguage();
    contentDiv.textContent = '';

    if (window.AgriI18n && typeof window.AgriI18n.tf === 'function') {
      const pMain = document.createElement('p');
      pMain.textContent = farmerName
        ? window.AgriI18n.tf('ks.welcomeNamed', { name: farmerName })
        : this.t('ks.welcomeGuest', "Hello 👋 I'm Kisan Sathi, your AI farming assistant.");
      contentDiv.appendChild(pMain);

      if (activeLang !== 'en') {
        const pEn = document.createElement('p');
        const small = document.createElement('small');
        small.style.color = 'var(--color-text-secondary)';
        small.textContent = farmerName
          ? `Hello ${farmerName}! 👋 I'm Kisan Sathi, your AI farming assistant.`
          : "Hello 👋 I'm Kisan Sathi, your AI farming assistant.";
        pEn.appendChild(small);
        contentDiv.appendChild(pEn);
      }
      return;
    }

    const hindiGreeting = farmerName
      ? `नमस्ते ${farmerName}! 👋 मैं Kisan Sathi हूँ, आपका AI कृषि सहायक। आप मुझसे फसलों, मौसम, सिंचाई, कीट नियंत्रण, या किसी भी कृषि समस्या के बारे में पूछ सकते हैं।`
      : 'नमस्ते 👋 मैं Kisan Sathi हूँ, आपका AI कृषि सहायक। आप मुझसे फसलों, मौसम, सिंचाई, कीट नियंत्रण, या किसी भी कृषि समस्या के बारे में पूछ सकते हैं।';

    const englishGreeting = farmerName
      ? `Hello ${farmerName}! 👋 I'm Kisan Sathi, your AI farming assistant. Ask me about crops, weather, irrigation, pest control, or any farming concerns.`
      : "Hello 👋 I'm Kisan Sathi, your AI farming assistant. Ask me about crops, weather, irrigation, pest control, or any farming concerns.";

    const pHi = document.createElement('p');
    pHi.textContent = hindiGreeting;

    const pEn = document.createElement('p');
    const small = document.createElement('small');
    small.style.color = 'var(--color-text-secondary)';
    small.textContent = englishGreeting;
    pEn.appendChild(small);

    contentDiv.appendChild(pHi);
    contentDiv.appendChild(pEn);
  }

  /** Active site language code ('en', 'hi', 'mr', …) from /i18n.js. */
  currentLanguage() {
    if (window.AgriI18n && typeof window.AgriI18n.lang === 'function') {
      return window.AgriI18n.lang();
    }
    return 'en';
  }

  getSystemPrompt() {
    if (!this.farmerProfile) {
      return this.baseSystemPrompt;
    }

    const p = this.farmerProfile;
    const landSize =
      p.land_size_acres !== null && p.land_size_acres !== undefined && p.land_size_acres !== ''
        ? `${p.land_size_acres} acres`
        : 'Not provided';

    const regionLabels = {
      'north-india': 'North India',
      'south-india': 'South India',
      'east-india': 'East India',
      'west-india': 'West India'
    };
    const waterLabels = {
      abundant: 'Abundant (Canal/Bore well)',
      adequate: 'Adequate (Well irrigation)',
      limited: 'Limited (Rainfall dependent)',
      scarce: 'Scarce (Drought prone)'
    };
    const experienceLabels = {
      beginner: 'Beginner (0-2 years)',
      intermediate: 'Intermediate (3-10 years)',
      experienced: 'Experienced (11-20 years)',
      expert: 'Expert (20+ years)'
    };

    const regionText = regionLabels[p.region] || p.region || 'Not provided';
    const waterText = waterLabels[p.water_availability] || p.water_availability || 'Not provided';
    const experienceText = experienceLabels[p.farming_experience] || p.farming_experience || 'Not provided';

    return `${this.baseSystemPrompt}

Farmer Profile Context (use these details automatically to give tailored advice without asking the farmer to repeat them):
- Name: ${p.full_name || 'Not provided'}
- Village: ${p.village || 'Not provided'}
- District: ${p.district || 'Not provided'}
- State: ${p.state || 'Not provided'}
- Region: ${regionText}
- Land Size: ${landSize}
- Soil Type: ${p.soil_type || 'Not provided'}
- Water Availability: ${waterText}
- Farming Experience: ${experienceText}
- Primary Crops: ${p.primary_crops || 'Not provided'}

Always personalize your recommendations (crops, varieties, fertilizers, irrigation, pest/disease control, seasonal timing, and government schemes) to this farmer's specific location, region, soil type, water availability, farming experience, land size, and primary crops.`;
  }

  initializeElements() {
    this.toggleBtn = document.getElementById('kisanSathiToggle');
    this.window = document.getElementById('kisanSathiWindow');
    this.closeBtn = document.getElementById('kisanSathiClose');
    this.messagesContainer = document.getElementById('kisanSathiMessages');
    this.input = document.getElementById('kisanSathiInput');
    this.form = document.getElementById('kisanSathiForm');
    this.sendBtn = document.getElementById('kisanSathiSendBtn');
    this.suggestionsContainer = document.getElementById('kisanSathiSuggestions');
    this.badge = document.getElementById('kisanSathiBadge');
  }

  attachEventListeners() {
    if (!this.toggleBtn || !this.window) {
      console.warn('⚠️ Kisan Sathi UI elements not found in HTML');
      return;
    }

    this.toggleBtn.addEventListener('click', () => this.toggleWindow());
    if (this.closeBtn) {
      this.closeBtn.addEventListener('click', () => this.closeWindow());
    }
    if (this.form) {
      this.form.addEventListener('submit', (e) => this.handleSubmit(e));
    }

    // Suggestion buttons
    const suggestionBtns = this.suggestionsContainer
      ? this.suggestionsContainer.querySelectorAll('.suggestion-btn')
      : document.querySelectorAll('.suggestion-btn');
    suggestionBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const question = btn.getAttribute('data-question');
        if (this.input) this.input.value = question;
        this.sendMessage(question);
      });
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.window && !this.window.classList.contains('hidden')) {
        this.closeWindow();
      }
    });
  }

  toggleWindow() {
    if (!this.window) return;
    this.window.classList.toggle('hidden');
    if (!this.window.classList.contains('hidden')) {
      if (this.input) this.input.focus();
      if (this.badge) this.badge.style.display = 'none';
    }
  }

  closeWindow() {
    if (!this.window) return;
    this.window.classList.add('hidden');
  }

  handleSubmit(e) {
    e.preventDefault();
    const message = this.input.value.trim();
    if (message) {
      this.sendMessage(message);
      this.input.value = '';
    }
  }

  sendMessage(message) {
    if (this.isLoading) {
      console.warn('⚠️ Already processing a message. Please wait.');
      return;
    }

    // Add user message to UI
    this.addMessageToUI(message, 'user');

    // Hide suggestions after first message
    if (this.suggestionsContainer) {
      this.suggestionsContainer.style.display = 'none';
    }

    // Show typing indicator
    this.showTypingIndicator();

    // Send to Groq API
    this.callGroqAPI(message);
  }

  async callGroqAPI(userMessage) {
    try {
      this.isLoading = true;
      if (this.sendBtn) this.sendBtn.disabled = true;

      // Add user message to conversation history
      this.conversationHistory.push({
        role: 'user',
        content: userMessage
      });

      // Prepare messages for API
      const messages = this.conversationHistory.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      console.log('📤 Sending request to /api/chat…');

      // mode: 'chat' keeps the chatbot on its own model bucket, and `language`
      // makes the reply come back in the farmer's selected language.
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'chat',
          language: this.currentLanguage(),
          messages: [
            {
              role: 'system',
              content: this.getSystemPrompt()
            },
            ...messages
          ]
        })
      });

      console.log('📥 Response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errMsg = errorData.error?.message || errorData.message || response.statusText || 'Unknown error';
        throw new Error(`API Error ${response.status}: ${errMsg}`);
      }

      const data = await response.json();
      console.log('✅ Groq AI response received successfully');

      const aiResponse = data.choices[0]?.message?.content || 'Sorry, I couldn\'t process your request. Please try again.';

      // Add AI response to conversation history
      this.conversationHistory.push({
        role: 'assistant',
        content: aiResponse
      });

      // Remove typing indicator and add AI response
      this.removeTypingIndicator();
      this.addMessageToUI(aiResponse, 'bot');

      // Save chat history
      this.saveChatHistory();
    } catch (error) {
      console.error('❌ Error calling Groq API:', error);
      this.removeTypingIndicator();

      let errorMessage = `Error: ${error.message}`;

      if (error.message.includes('401')) {
        errorMessage = this.t('ks.errAuth', '❌ Authentication failed. Please check API configuration.');
      } else if (error.message.includes('429')) {
        errorMessage = this.t('ks.errRate', '⏱️ Rate limit exceeded. Please wait a moment and try again.');
      } else if (error.message.includes('Failed to fetch')) {
        errorMessage = this.t('ks.errNet', '🌐 Network error. Please check your internet connection.');
      }

      this.addMessageToUI(errorMessage, 'bot');
    } finally {
      this.isLoading = false;
      if (this.sendBtn) this.sendBtn.disabled = false;
      if (this.input) this.input.focus();
    }
  }

  formatInlineMarkdown(escapedLine) {
    return escapedLine
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  }

  formatBotMessage(rawText) {
    if (!rawText) return '';
    const escaped = this.escapeHtml(String(rawText).replace(/\r\n/g, '\n'));
    const lines = escaped.split('\n');

    const blocks = [];
    let listType = null;
    let listItems = [];
    let paragraphLines = [];

    const flushParagraph = () => {
      if (paragraphLines.length > 0) {
        blocks.push(`<p>${paragraphLines.join('<br>')}</p>`);
        paragraphLines = [];
      }
    };

    const flushList = () => {
      if (listType && listItems.length > 0) {
        blocks.push(`<${listType}>${listItems.map(item => `<li>${item}</li>`).join('')}</${listType}>`);
        listType = null;
        listItems = [];
      }
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();

      // Skip blank lines or horizontal rule dividers (---, ***, ===)
      if (!trimmed || /^([-*_])\1{2,}$/.test(trimmed) || /^={3,}$/.test(trimmed)) {
        flushParagraph();
        flushList();
        continue;
      }

      // Markdown headings (# Title) -> bold paragraph
      const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
      if (headingMatch) {
        flushParagraph();
        flushList();
        blocks.push(`<p><strong>${this.formatInlineMarkdown(headingMatch[1])}</strong></p>`);
        continue;
      }

      // Unordered list (- item or * item)
      const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (ulMatch) {
        flushParagraph();
        if (listType && listType !== 'ul') flushList();
        listType = 'ul';
        listItems.push(this.formatInlineMarkdown(ulMatch[1]));
        continue;
      }

      // Ordered list (1. item or 1) item)
      const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (olMatch) {
        flushParagraph();
        if (listType && listType !== 'ol') flushList();
        listType = 'ol';
        listItems.push(this.formatInlineMarkdown(olMatch[1]));
        continue;
      }

      // Regular text line
      flushList();
      paragraphLines.push(this.formatInlineMarkdown(trimmed));
    }

    flushParagraph();
    flushList();

    return blocks.join('');
  }

  addMessageToUI(message, sender) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `kisan-sathi-message ${sender}-message`;

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    if (sender === 'bot') {
      contentDiv.innerHTML = this.formatBotMessage(message);
    } else {
      contentDiv.textContent = message;
    }

    messageDiv.appendChild(contentDiv);
    this.messagesContainer.appendChild(messageDiv);
    this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
  }

  showTypingIndicator() {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'kisan-sathi-message bot-message';
    messageDiv.id = 'typing-indicator';

    const contentDiv = document.createElement('div');
    contentDiv.className = 'typing-indicator';

    for (let i = 0; i < 3; i++) {
      const dot = document.createElement('div');
      dot.className = 'typing-dot';
      contentDiv.appendChild(dot);
    }

    messageDiv.appendChild(contentDiv);
    this.messagesContainer.appendChild(messageDiv);
    this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
  }

  removeTypingIndicator() {
    const typingIndicator = document.getElementById('typing-indicator');
    if (typingIndicator) {
      typingIndicator.remove();
    }
  }

  saveChatHistory() {
    const limitedHistory = this.conversationHistory.slice(-10);
    try {
      sessionStorage.setItem('kisanSathiHistory', JSON.stringify(limitedHistory));
    } catch (error) {
      console.warn('⚠️ Could not save chat history:', error);
    }
  }

  loadChatHistory() {
    try {
      const savedHistory = sessionStorage.getItem('kisanSathiHistory');
      if (savedHistory) {
        this.conversationHistory = JSON.parse(savedHistory);
        console.log('📖 Loaded previous chat history');
      }
    } catch (error) {
      console.error('Error loading chat history:', error);
    }
  }

  escapeHtml(text) {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
  }

  clearHistory() {
    this.conversationHistory = [];
    sessionStorage.removeItem('kisanSathiHistory');
    if (this.messagesContainer) {
      this.messagesContainer.innerHTML = '';
    }
    console.log('🗑️ Chat history cleared');
  }

  showErrorMessage(message) {
    console.error(message);
    if (this.messagesContainer) {
      const messageDiv = document.createElement('div');
      messageDiv.className = 'kisan-sathi-message bot-message';
      messageDiv.innerHTML = `<div class="message-content">${this.escapeHtml(message)}</div>`;
      this.messagesContainer.appendChild(messageDiv);
    }
  }
}

// Initialize Kisan Sathi as soon as DOM is ready (handles late-loaded modules too)
function initKisanSathi() {
  if (window.kisanSathi) return;
  window.kisanSathi = new KisanSathi();
  console.log('✅ Kisan Sathi AI Assistant loaded successfully!');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initKisanSathi);
} else {
  initKisanSathi();
}
