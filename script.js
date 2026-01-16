document.addEventListener('DOMContentLoaded', () => {
    // State
    const state = {
        words: [],
        currentIndex: 0,
        wpm: 300,
        isPlaying: false,
        intervalId: null
    };

    // DOM Elements
    const elements = {
        startScreen: document.getElementById('startScreen'),
        uploadArea: document.getElementById('uploadArea'),
        fileInput: document.getElementById('fileInput'),
        readerDisplay: document.getElementById('readerDisplay'),
        currentWord: document.getElementById('currentWord'),
        controlsBar: document.getElementById('controlsBar'),
        progressBar: document.getElementById('progressBar'),
        currentProgress: document.getElementById('currentProgress'),
        toggleBtn: document.getElementById('toggleBtn'),
        restartBtn: document.getElementById('restartBtn'),
        wpmInput: document.getElementById('wpmInput'),
        playIcon: document.querySelector('.play-icon'),
        pauseIcon: document.querySelector('.pause-icon'),
        header: document.querySelector('header')
    };

    // Force reset on load
    elements.progressBar.value = 0;
    elements.currentProgress.textContent = '0%';
    elements.fileInput.value = ''; // Reset file input too

    // --- Core Logic ---

    // Calculate delay in ms based on WPM
    // 60000 ms per minute / WPM = ms per word
    const getDelay = () => Math.floor(60000 / state.wpm);

    const loadContent = (text) => {
        // Simple splitting by whitespace, filtering empty strings
        state.words = text.trim().split(/\s+/).filter(w => w.length > 0);
        state.currentIndex = 0;

        // Update UI to Reading Mode
        elements.startScreen.classList.add('hidden');
        elements.readerDisplay.classList.remove('hidden');
        elements.header.style.opacity = '0.3'; // Dim header logic

        // Initialize Progress Bar
        elements.progressBar.max = state.words.length - 1;
        elements.progressBar.value = 0;

        updateDisplay();
    };

    const updateDisplay = () => {
        if (state.words.length === 0) return;

        const word = state.words[state.currentIndex];

        // Calculate "Optimal Recognition Point" (Pivot)
        // Simple heuristic: Middle of the word, slightly biased to left for even lengths
        let pivotIndex = 0;
        if (word.length > 1) {
            pivotIndex = Math.floor((word.length - 1) / 2);
        }

        const prefix = word.substring(0, pivotIndex);
        const pivot = word[pivotIndex];
        const suffix = word.substring(pivotIndex + 1);

        // Render with spans for Grid alignment
        elements.currentWord.innerHTML = `
            <span class="word-prefix">${prefix}</span>
            <span class="word-pivot">${pivot}</span>
            <span class="word-suffix">${suffix}</span>
        `;

        // Update progress UI
        elements.progressBar.value = state.currentIndex;
        const percent = Math.round((state.currentIndex / (state.words.length - 1)) * 100) || 0;
        elements.currentProgress.textContent = `${percent}%`;
    };

    const nextWord = () => {
        if (state.currentIndex >= state.words.length - 1) {
            pauseReader();
            return;
        }
        state.currentIndex++;
        updateDisplay();
    };

    const startReader = () => {
        if (state.words.length === 0) return;
        state.isPlaying = true;

        // Toggle Icons
        elements.playIcon.classList.add('hidden');
        elements.pauseIcon.classList.remove('hidden');

        // Clear any existing interval to be safe
        if (state.intervalId) clearInterval(state.intervalId);

        state.intervalId = setInterval(nextWord, getDelay());
    };

    const pauseReader = () => {
        state.isPlaying = false;
        if (state.intervalId) {
            clearInterval(state.intervalId);
            state.intervalId = null;
        }

        // Toggle Icons
        elements.playIcon.classList.remove('hidden');
        elements.pauseIcon.classList.add('hidden');
    };

    const toggleReader = () => {
        if (state.isPlaying) {
            pauseReader();
        } else {
            startReader();
        }
    };

    const restartReader = () => {
        pauseReader();
        state.currentIndex = 0;

        // Return to start screen
        elements.readerDisplay.classList.add('hidden');
        elements.startScreen.classList.remove('hidden');
        elements.header.style.opacity = '1';
        elements.fileInput.value = '';
    };

    const updateSpeed = (newWpm) => {
        state.wpm = parseInt(newWpm, 10);
        // If playing, restart interval with new speed
        if (state.isPlaying) {
            clearInterval(state.intervalId);
            state.intervalId = setInterval(nextWord, getDelay());
        }
        saveSettings();
    };

    const seekTo = (index) => {
        state.currentIndex = parseInt(index, 10);
        updateDisplay();
    };

    // --- File Handling ---

    const extractTextFromHtml = (htmlContent) => {
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlContent, 'text/html');
        return doc.body.innerText || doc.body.textContent;
    };

    const parseEpub = async (file) => {
        try {
            const zip = await JSZip.loadAsync(file);
            const textChunks = [];

            // Filter for HTML/XHTML files
            const htmlFiles = Object.keys(zip.files).filter(filename =>
                /\.(xhtml|html|htm)$/i.test(filename) && !filename.includes('__MACOSX')
            );

            // Sort to attempt chapter order
            htmlFiles.sort();

            for (const filename of htmlFiles) {
                const content = await zip.files[filename].async('string');
                const text = extractTextFromHtml(content);
                textChunks.push(text);
            }

            if (textChunks.length === 0) {
                alert('No text content found in this EPUB.');
                return;
            }

            const fullText = textChunks.join(' ');
            loadContent(fullText);

        } catch (e) {
            console.error('Error reading EPUB:', e);
            alert('Failed to read EPUB file. Please ensure it is a valid file.');
        }
    };

    const handleFile = (file) => {
        if (!file) return;

        const fileName = file.name.toLowerCase();

        if (fileName.endsWith('.epub')) {
            parseEpub(file);
        } else {
            // Assume text
            const reader = new FileReader();
            reader.onload = (e) => {
                const text = e.target.result;
                loadContent(text);
            };
            reader.readAsText(file);
        }
    };

    // --- Event Listeners ---

    elements.fileInput.addEventListener('change', (e) => {
        handleFile(e.target.files[0]);
    });

    // Drag and Drop Visuals
    elements.uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        elements.uploadArea.classList.add('dragover');
    });

    elements.uploadArea.addEventListener('dragleave', () => {
        elements.uploadArea.classList.remove('dragover');
    });

    elements.uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        elements.uploadArea.classList.remove('dragover');
        if (e.dataTransfer.files.length) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    // Sample Files
    const loadSample = async (filename) => {
        try {
            const response = await fetch(filename);
            if (!response.ok) throw new Error('Failed to load sample');
            const blob = await response.blob();
            // Create a fake file object to pass to parseEpub/handleFile logic, or just call parseEpub logic directly
            // Since we know they are EPUBS:
            await parseEpub(blob);
        } catch (error) {
            console.error(error);
            alert('Could not load sample book.');
        }
    };

    document.querySelectorAll('.sample-card').forEach(btn => {
        btn.addEventListener('click', () => {
            const file = btn.dataset.file;
            if (file) loadSample(file);
        });
    });

    // Controls
    elements.toggleBtn.addEventListener('click', toggleReader);
    elements.restartBtn.addEventListener('click', restartReader);

    elements.wpmInput.addEventListener('change', (e) => updateSpeed(e.target.value));
    elements.wpmInput.addEventListener('input', (e) => updateSpeed(e.target.value)); // Live update

    // Custom Spin Buttons
    const adjustSpeed = (delta) => {
        let newSpeed = parseInt(elements.wpmInput.value, 10) + delta;
        // Clamp values
        const min = parseInt(elements.wpmInput.getAttribute('min'), 10);
        const max = parseInt(elements.wpmInput.getAttribute('max'), 10);
        if (newSpeed < min) newSpeed = min;
        if (newSpeed > max) newSpeed = max;

        elements.wpmInput.value = newSpeed;
        updateSpeed(newSpeed);
    };

    document.getElementById('wpmDecrease').addEventListener('click', () => adjustSpeed(-10));
    document.getElementById('wpmIncrease').addEventListener('click', () => adjustSpeed(10));

    elements.progressBar.addEventListener('input', (e) => {
        pauseReader(); // Pause while seeking
        seekTo(e.target.value);
    });

    // Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
        if (e.code === 'Space' && state.words.length > 0) {
            e.preventDefault(); // Prevent scrolling
            toggleReader();
        }
    });
    // --- Settings Logic ---

    const themes = {
        dark: {
            '--bg-color': '#0d1117',
            '--text-primary': '#e6edf3',
            '--text-secondary': '#8b949e',
            '--accent': '#58a6ff',
            '--glass-bg': 'rgba(22, 27, 34, 0.7)',
            '--glass-border': 'rgba(255, 255, 255, 0.1)',
            '--focus-point': '#ff6b6b'
        },
        light: {
            '--bg-color': '#ffffff',
            '--text-primary': '#24292f',
            '--text-secondary': '#57606a',
            '--accent': '#0969da',
            '--glass-bg': 'rgba(255, 255, 255, 0.7)',
            '--glass-border': 'rgba(27, 31, 35, 0.15)',
            '--focus-point': '#cf222e'
        }
    };

    const settingsElements = {
        modal: document.getElementById('settingsModal'),
        openBtn: document.getElementById('settingsBtn'),
        closeBtn: document.getElementById('closeSettingsBtn'),
        themeBtns: document.querySelectorAll('.theme-btn'),
        fontSize: document.getElementById('fontSizeInput'),
        fontFamily: document.getElementById('fontFamilyInput'),
        bgColor: document.getElementById('bgColorInput'),
        textColor: document.getElementById('textColorInput'),
        highlightColor: document.getElementById('highlightColorInput')
    };

    // Toggle Modal
    const toggleSettings = () => {
        settingsElements.modal.classList.toggle('hidden');
    };

    settingsElements.openBtn.addEventListener('click', toggleSettings);
    settingsElements.closeBtn.addEventListener('click', toggleSettings);

    // Close on backdrop click
    settingsElements.modal.addEventListener('click', (e) => {
        if (e.target === settingsElements.modal) toggleSettings();
    });

    // Theme Switching
    const applyTheme = (themeName) => {
        const theme = themes[themeName];
        if (!theme) return;

        // Update CSS Variables
        Object.entries(theme).forEach(([key, value]) => {
            document.documentElement.style.setProperty(key, value);
        });

        // Update Color Pickers to match theme
        settingsElements.bgColor.value = theme['--bg-color'];
        settingsElements.textColor.value = theme['--text-primary'];
        settingsElements.highlightColor.value = theme['--focus-point'];

        // Update Buttons
        settingsElements.themeBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.theme === themeName);
        });
        saveSettings();
    };

    settingsElements.themeBtns.forEach(btn => {
        btn.addEventListener('click', () => applyTheme(btn.dataset.theme));
    });

    // Live Customization
    const updateVariable = (key, value) => {
        document.documentElement.style.setProperty(key, value);
        saveSettings();
    };

    settingsElements.fontSize.addEventListener('input', (e) => {
        updateVariable('--word-size', `${e.target.value}rem`);
    });

    settingsElements.fontFamily.addEventListener('change', (e) => {
        updateVariable('--word-font', e.target.value);
    });

    settingsElements.bgColor.addEventListener('input', (e) => {
        updateVariable('--bg-color', e.target.value);
        // Deselect theme buttons when custom color used
        settingsElements.themeBtns.forEach(btn => btn.classList.remove('active'));
    });

    settingsElements.textColor.addEventListener('input', (e) => {
        updateVariable('--text-primary', e.target.value);
    });

    settingsElements.highlightColor.addEventListener('input', (e) => {
        updateVariable('--focus-point', e.target.value);
    });

    // --- Persistence ---
    const saveSettings = () => {
        const settings = {
            wpm: state.wpm,
            theme: document.querySelector('.theme-btn.active')?.dataset.theme || 'custom',
            fontSize: getComputedStyle(document.documentElement).getPropertyValue('--word-size').trim(),
            fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--word-font').trim(),
            bgColor: getComputedStyle(document.documentElement).getPropertyValue('--bg-color').trim(),
            textColor: getComputedStyle(document.documentElement).getPropertyValue('--text-primary').trim(),
            highlightColor: getComputedStyle(document.documentElement).getPropertyValue('--focus-point').trim()
        };
        localStorage.setItem('speedReaderSettings', JSON.stringify(settings));
    };

    const loadSettings = () => {
        const saved = localStorage.getItem('speedReaderSettings');
        if (!saved) return;

        try {
            const settings = JSON.parse(saved);

            // Restore WPM
            if (settings.wpm) {
                elements.wpmInput.value = settings.wpm;
                updateSpeed(settings.wpm);
            }

            // Restore Theme State or Custom Colors
            if (settings.theme && settings.theme !== 'custom') {
                applyTheme(settings.theme);

                // Re-apply critical custom overrides that might have been saved on top of the theme 
                // (though currently UI switches to 'custom' on color tweak, this is safe)
                if (settings.fontSize) updateVariable('--word-size', settings.fontSize);
                if (settings.fontFamily) updateVariable('--word-font', settings.fontFamily);
            } else {
                settingsElements.themeBtns.forEach(btn => btn.classList.remove('active'));
                // Identify as custom: restore all individual saved colors
                if (settings.bgColor) updateVariable('--bg-color', settings.bgColor);
                if (settings.textColor) updateVariable('--text-primary', settings.textColor);
                if (settings.highlightColor) updateVariable('--focus-point', settings.highlightColor);

                // Also restore fonts since we aren't calling applyTheme
                if (settings.fontSize) updateVariable('--word-size', settings.fontSize);
                if (settings.fontFamily) updateVariable('--word-font', settings.fontFamily);
            }

            // Sync UI Inputs with enforced state
            settingsElements.fontSize.value = parseFloat(settings.fontSize) || 4;
            settingsElements.fontFamily.value = settings.fontFamily || "'Outfit', sans-serif";
            // We need to pull the CURRENT values for the color pickers, as applyTheme might have changed them
            settingsElements.bgColor.value = getComputedStyle(document.documentElement).getPropertyValue('--bg-color').trim();
            settingsElements.textColor.value = getComputedStyle(document.documentElement).getPropertyValue('--text-primary').trim();
            settingsElements.highlightColor.value = getComputedStyle(document.documentElement).getPropertyValue('--focus-point').trim();

        } catch (e) {
            console.error('Failed to load settings:', e);
        }
    };

    // Load on start
    loadSettings();
});
