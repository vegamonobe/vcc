// Agent Interface - Receives calls from SmartQueue VCC6
let sdk;
let currentCall;
let isAudioMuted = false;
let isVideoMuted = false;
let isLoggedIn = false;
let agentStatus = 'Offline';

// DOM elements
const loginBtn = document.getElementById('loginBtn');
const onlineBtn = document.getElementById('onlineBtn');
const offlineBtn = document.getElementById('offlineBtn');
const logoutBtn = document.getElementById('logoutBtn');
const answerBtn = document.getElementById('answerBtn');
const hangupBtn = document.getElementById('hangupBtn');
const muteBtn = document.getElementById('muteBtn');
const videoBtn = document.getElementById('videoBtn');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const statusMessage = document.getElementById('statusMessage');
const statusBadge = document.getElementById('statusBadge');
const agentName = document.getElementById('agentName');
const callControls = document.getElementById('callControls');
const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');

window.addEventListener('DOMContentLoaded', () => {
    console.log('Agent workspace loaded');
    initSDK();
    setupEventListeners();
});

async function initSDK() {
    try {
        sdk = VoxImplant.getInstance();
        
        // SDK event listeners
        sdk.on(VoxImplant.Events.SDKReady, onSDKReady);
        sdk.on(VoxImplant.Events.ConnectionEstablished, () => {
            console.log('Connected to Voximplant');
        });
        sdk.on(VoxImplant.Events.ConnectionFailed, (e) => {
            console.error('Connection failed:', e);
            updateStatus('Connection failed', 'error');
        });
        sdk.on(VoxImplant.Events.ConnectionClosed, () => {
            console.log('Connection closed');
            resetToLoggedOut();
        });
        sdk.on(VoxImplant.Events.AuthResult, onAuthResult);
        sdk.on(VoxImplant.Events.IncomingCall, onIncomingCall);
        
        // Initialize with SmartQueue support
        await sdk.init({
            micRequired: true,
            videoSupport: true,
            node: VoxImplant.ConnectionNode.NODE_2,
            queueType: VoxImplant.QueueTypes.SmartQueue  // CRITICAL for agents
        });
        
        console.log('SDK initialized for agent with SmartQueue');
        
    } catch (error) {
        console.error('SDK init error:', error);
        updateStatus('Failed to initialize: ' + error.message, 'error');
    }
}

function setupEventListeners() {
    loginBtn.addEventListener('click', handleLogin);
    onlineBtn.addEventListener('click', handleGoOnline);
    offlineBtn.addEventListener('click', handleGoOffline);
    logoutBtn.addEventListener('click', handleLogout);
    answerBtn.addEventListener('click', handleAnswer);
    hangupBtn.addEventListener('click', handleHangup);
    muteBtn.addEventListener('click', handleMute);
    videoBtn.addEventListener('click', handleVideo);
}

function onSDKReady() {
    console.log('SDK Ready');
    updateStatus('SDK ready - please login', 'info');
    loginBtn.disabled = false;
}

function onAuthResult(e) {
    if (e.result) {
        console.log('Agent logged in successfully');
        isLoggedIn = true;
        agentName.textContent = e.displayName || usernameInput.value.split('@')[0];
        
        loginBtn.disabled = true;
        usernameInput.disabled = true;
        passwordInput.disabled = true;
        onlineBtn.disabled = false;
        logoutBtn.disabled = false;
        
        updateStatus('Logged in! Click "Go Ready" to receive calls', 'success');
        
    } else {
        console.error('Login failed:', e.code);
        updateStatus('Login failed: Code ' + e.code, 'error');
        loginBtn.disabled = false;
    }
}

function onIncomingCall(e) {
    console.log('Incoming call received!');
    currentCall = e.call;
    
    updateStatus('Incoming call! Click "Answer" to connect', 'warning');
    callControls.style.display = 'flex';
    answerBtn.disabled = false;
    
    // Setup call event listeners
    setupCallEventListeners();
}

async function handleLogin() {
    const username = usernameInput.value.trim();
    const password = passwordInput.value.trim();
    
    if (!username || !password) {
        updateStatus('Please enter username and password', 'error');
        return;
    }
    
    loginBtn.disabled = true;
    updateStatus('Connecting...', 'info');
    
    try {
        await sdk.connect(false);
        await sdk.login(username, password);
        
    } catch (error) {
        console.error('Login error:', error);
        updateStatus('Login error: ' + error.message, 'error');
        loginBtn.disabled = false;
    }
}

async function handleGoOnline() {
    try {
        // Set agent status to Ready (not just Online) to receive calls from SmartQueue
        await sdk.setOperatorACDStatus(VoxImplant.OperatorACDStatuses.Ready);
        agentStatus = 'Ready';
        statusBadge.textContent = 'Ready';
        statusBadge.className = 'status-badge online';
        
        onlineBtn.disabled = true;
        offlineBtn.disabled = false;
        
        updateStatus('You are now READY and will receive calls', 'success');
        console.log('Agent status set to Ready');
        
    } catch (error) {
        console.error('Failed to go Ready:', error);
        updateStatus('Failed to go Ready: ' + error.message, 'error');
    }
}

async function handleGoOffline() {
    try {
        // Set agent status to Offline
        await sdk.setOperatorACDStatus(VoxImplant.OperatorACDStatuses.Offline);
        agentStatus = 'Offline';
        statusBadge.textContent = 'Offline';
        statusBadge.className = 'status-badge offline';
        
        onlineBtn.disabled = false;
        offlineBtn.disabled = true;
        
        updateStatus('You are now OFFLINE and will not receive calls', 'info');
        console.log('Agent status set to Offline');
        
    } catch (error) {
        console.error('Failed to go offline:', error);
        updateStatus('Failed to go offline: ' + error.message, 'error');
    }
}

function handleLogout() {
    sdk.disconnect();
    resetToLoggedOut();
}

async function handleAnswer() {
    if (!currentCall) {
        console.error('[AGENT] No hay llamada para contestar');
        return;
    }
    
    console.log('[AGENT] Solicitando acceso a cámara/micrófono...');
    
    try {
        // Request camera and microphone access
        const localStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true
        });
        
        console.log('[AGENT] ✓ Acceso a medios concedido:', localStream);
        console.log('[AGENT] Video tracks:', localStream.getVideoTracks());
        console.log('[AGENT] Audio tracks:', localStream.getAudioTracks());
        
        console.log('[AGENT] Contestando llamada con video habilitado...');
        
        // Show local video immediately
        localVideo.srcObject = localStream;
        localVideo.play().catch(err => {
            console.error('Error playing local video:', err);
        });
        
        console.log('[AGENT] Contestando llamada con video habilitado...');

          // Answer the call WITH the local stream
        currentCall.answer(localStream, {}, {
            receiveVideo: true,
            sendVideo: true
        });
        
        answerBtn.disabled = true;
        hangupBtn.disabled = false;
        muteBtn.disabled = false;
        videoBtn.disabled = false;
        
        updateStatus('Call answered - connected to customer', 'success');
        statusBadge.textContent = 'In Call';
        statusBadge.className = 'status-badge busy';
        
    } catch (error) {
        console.error('[AGENT] Error al contestar llamada:', error);
        if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
            updateStatus('Permiso de cámara/micrófono denegado', 'error');
        } else {
            updateStatus('Error al contestar: ' + error.message, 'error');
        }
    }
}

function handleHangup() {
    if (currentCall) {
        currentCall.hangup();
        currentCall = null;
        resetCallUI();
    }
}

function handleMute() {
    if (!currentCall) return;
    isAudioMuted = !isAudioMuted;
    currentCall.muteMicrophone(isAudioMuted);
    muteBtn.textContent = isAudioMuted ? 'Unmute' : 'Mute';
    console.log('Microphone', isAudioMuted ? 'muted' : 'unmuted');
}

function handleVideo() {
    if (!currentCall) return;
    isVideoMuted = !isVideoMuted;
    currentCall.sendVideo(!isVideoMuted);
    videoBtn.textContent = isVideoMuted ? 'Video On' : 'Video Off';
    console.log('Video', isVideoMuted ? 'disabled' : 'enabled');
}

function setupCallEventListeners() {
      if (!currentCall) {
        console.error('No call to setup listeners');
        return;
    }
    
    console.log('Setting up call event listeners...');
    currentCall.on(VoxImplant.CallEvents.Connected, () => {
        console.log('✓ Call connected');
        updateStatus('Call connected!', 'success');
    });
    
    currentCall.on(VoxImplant.CallEvents.Disconnected, () => {
        console.log('Call disconnected');
        updateStatus('Call ended', 'info');
        currentCall = null;
        resetCallUI();
    });
    
    currentCall.on(VoxImplant.CallEvents.Failed, (e) => {
        console.error('Call failed:', e);
        updateStatus('Call failed: ' + (e.reason || 'Unknown'), 'error');
        currentCall = null;
        resetCallUI();
    });
    
    /*currentCall.on(VoxImplant.CallEvents.LocalVideoStreamAdded, (e) => {
        console.log('Agent local video stream added:', e);
        console.log('Stream:', e.stream);
        console.log('Stream tracks:', e.stream ? e.stream.getTracks() : 'no stream');
        
        if (e.stream) {
            localVideo.srcObject = e.stream;
            localVideo.play().then(() => {
                console.log('✓ Agent local video playing');
            }).catch(err => {
                console.error('✗ Error playing agent local video:', err);
            });
        }
    });*/
    currentCall.on(VoxImplant.CallEvents.EndpointAdded, (e) => {
        console.log('Customer endpoint added:', e.endpoint);
        
        // Listen for customer's media streams
        e.endpoint.on(VoxImplant.EndpointEvents.RemoteMediaAdded, (evt) => {
            console.log('Customer remote media added:', evt);
            console.log('MediaRenderer:', evt.mediaRenderer);
            
            if (evt.mediaRenderer) {
                const kind = evt.mediaRenderer.kind;
                console.log('Kind:', kind);
                
                if (kind === 'video') {
                    console.log('Setting customer remote video...');
                    remoteVideo.srcObject = evt.mediaRenderer.stream;
                    remoteVideo.play().catch(err => {
                        console.error('Error playing remote video:', err);
                    }).then(() => {
                        console.log('✓ Customer video playing');
                    });
                } else if (kind === 'audio') {
                    console.log('✓ Customer audio received');
                    // Audio is handled automatically through video element
                }
            } else {
                console.log('Not video or no mediaRenderer');
            }
        });
        
        e.endpoint.on(VoxImplant.EndpointEvents.RemoteMediaRemoved, (evt) => {
            console.log('Remote media removed:', evt.mediaRenderer);
            if (evt.mediaRenderer && evt.mediaRenderer.kind === 'video') {
                remoteVideo.srcObject = null;
            }
        });
    });




}

function updateStatus(message, type = 'info') {
    statusMessage.textContent = message;
    statusMessage.className = 'status-message ' + type;
    console.log('[Status]', message);
}

function resetCallUI() {
    callControls.style.display = 'none';
    answerBtn.disabled = true;
    hangupBtn.disabled = true;
    muteBtn.disabled = true;
    videoBtn.disabled = true;
    muteBtn.textContent = 'Mute';
    videoBtn.textContent = 'Video Off';
    isAudioMuted = false;
    isVideoMuted = false;
    
    // Stop and clear video streams
    if (localVideo.srcObject) {
        const tracks = localVideo.srcObject.getTracks();
        tracks.forEach(track => {
            console.log('Stopping local track:', track.kind);
            track.stop();
        });
        localVideo.srcObject = null;
    }
    
    if (remoteVideo.srcObject) {
        const tracks = remoteVideo.srcObject.getTracks();
        tracks.forEach(track => {
            console.log('Stopping remote track:', track.kind);
            track.stop();
        });
        remoteVideo.srcObject = null;
    }
    
    if (agentStatus === 'Ready') {
        statusBadge.textContent = 'Ready';
        statusBadge.className = 'status-badge online';
        updateStatus('Ready for next call', 'success');
    }
}

function resetToLoggedOut() {
    isLoggedIn = false;
    agentStatus = 'Offline';
    
    loginBtn.disabled = false;
    loginBtn.textContent = 'Login';
    usernameInput.disabled = false;
    passwordInput.disabled = false;
    onlineBtn.disabled = true;
    offlineBtn.disabled = true;
    logoutBtn.disabled = true;
    
    statusBadge.textContent = 'Offline';
    statusBadge.className = 'status-badge offline';
    agentName.textContent = 'Not logged in';
    
    resetCallUI();
    updateStatus('Logged out - please login again', 'info');
}
