(() => {
    /*
     * SPEAR Fake Deafen — Android (Revenge / Vendetta-compatible plugin)
     * Others in the voice channel see you deafened (and muted), but you still hear them.
     * Toggle: the switch in the plugin settings, or the /fakedeafen command.
     *
     * How: Discord tells the server your voice state with gateway opcode 4 (self_mute / self_deaf).
     * While Fake Deafen is ON, those two values are sent as "true"; your real audio is not touched.
     */
    const TAG = "[SPEAR Fake Deafen]";
    const VOICE_STATE_UPDATE_OP = 4;

    const { metro, ui, plugin, storage: vdStorage, logger, commands } = vendetta;
    const { findByProps, findByStoreName, common } = metro;
    const { FluxDispatcher, React, ReactNative } = common;
    const storage = plugin.storage;

    function log(...args) {
        try { logger.log(TAG, ...args); } catch { }
        try { console.log(TAG, ...args); } catch { }
    }

    function toast(text) {
        try { ui.toasts.showToast(text); } catch { }
    }

    let enabled = false;
    let patchedSocket = null;
    let originalSend = null;

    function patchSocket() {
        let socket;
        try {
            const store = findByStoreName("GatewayConnectionStore");
            socket = store && store.getSocket();
        } catch (e) {
            log("gateway not found", e);
            return;
        }
        if (!socket || socket === patchedSocket || typeof socket.send !== "function") return;
        unpatchSocket();
        originalSend = socket.send;
        socket.send = function (op, data, ...rest) {
            if (enabled && op === VOICE_STATE_UPDATE_OP && data && typeof data === "object") {
                data = { ...data, self_mute: true, self_deaf: true };
            }
            return originalSend.call(this, op, data, ...rest);
        };
        patchedSocket = socket;
    }

    function unpatchSocket() {
        if (patchedSocket && originalSend) patchedSocket.send = originalSend;
        patchedSocket = null;
        originalSend = null;
    }

    // Makes Discord send your voice state again (deafen + undeafen), so the change shows right away.
    // You end up really undeafened; only what the others see changes.
    function resendVoiceState() {
        const actions = findByProps("toggleSelfDeaf");
        if (!actions) { log("toggleSelfDeaf not found"); return; }
        try {
            actions.toggleSelfDeaf();
            setTimeout(() => { try { actions.toggleSelfDeaf(); } catch (e) { log(e); } }, 300);
        } catch (e) {
            log("resend failed", e);
        }
    }

    function setFakeDeafen(on) {
        patchSocket();
        if (!patchedSocket) {
            toast("Fake Deafen: ma l9itch l connexion dyal Discord ❌");
            storage.active = false;
            return;
        }
        enabled = on;
        storage.active = on;
        resendVoiceState();
        toast(on ? "Fake Deafen ON 🎧 (kaychoufok msddod, w nta katsm3)" : "Fake Deafen OFF");
        log(on ? "ON" : "OFF");
    }

    function onConnectionOpen() {
        setTimeout(patchSocket, 0);
    }

    function Settings() {
        vdStorage.useProxy(storage);
        const { FormSection, FormSwitchRow, FormText } = ui.components.Forms;
        const h = React.createElement;
        return h(ReactNative.ScrollView, { style: { flex: 1 } },
            h(FormSection, { title: "SPEAR Fake Deafen" },
                h(FormSwitchRow, {
                    label: "Fake Deafen",
                    subLabel: "Others see you deafened + muted, you still hear them",
                    value: !!storage.active,
                    onValueChange: v => setFakeDeafen(v)
                }),
                h(FormText, null, "You can also type /fakedeafen in any chat. It turns off when Discord restarts.")
            )
        );
    }

    let unregisterCommand = null;

    return {
        onLoad() {
            storage.active = false; // always start OFF
            patchSocket();
            FluxDispatcher.subscribe("CONNECTION_OPEN", onConnectionOpen);
            try {
                unregisterCommand = commands.registerCommand({
                    name: "fakedeafen",
                    displayName: "fakedeafen",
                    description: "Turn Fake Deafen on / off",
                    displayDescription: "Turn Fake Deafen on / off",
                    options: [],
                    // Return nothing: nothing is posted in the chat.
                    execute: () => { setFakeDeafen(!enabled); }
                });
            } catch (e) {
                log("command not registered", e);
            }
            log("started");
        },
        onUnload() {
            FluxDispatcher.unsubscribe("CONNECTION_OPEN", onConnectionOpen);
            try { unregisterCommand && unregisterCommand(); } catch { }
            const wasOn = enabled;
            enabled = false;
            storage.active = false;
            if (wasOn) resendVoiceState();
            unpatchSocket();
        },
        settings: Settings
    };
})()
