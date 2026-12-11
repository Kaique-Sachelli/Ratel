package com.ratel.node;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Ratel Node — App Android Oficial para conectar celulares ao Ratel PC via Cabo USB (ADB)
 * Suporta 2 modos:
 *  - Modo Monitor & Controle (Celular 2): painel ao vivo via túnel USB 127.0.0.1:4791
 *  - Modo Nó de IA Auxiliar (Celular 1): telemetria do aparelho + saúde do servidor IA local :8080
 */
public class MainActivity extends Activity {

    private static final String PREFS_NAME = "ratel_node_prefs";
    private static final String KEY_MODE = "mode";
    private static final String KEY_MONITOR_URL = "monitor_url";
    private static final String DEFAULT_USB_MONITOR_URL = "http://127.0.0.1:4791";

    private static final String TERMUX_CMD =
            "~/llama.cpp/build/bin/llama-server -m ~/models/qwen2.5-1.5b.gguf --host 0.0.0.0 --port 8080 -c 4096 -t 4";

    private SharedPreferences prefs;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private String currentMode = "monitor";
    private String monitorUrl = DEFAULT_USB_MONITOR_URL;

    private Button tabMonitorBtn;
    private Button tabAiBtn;
    private LinearLayout monitorContainer;
    private ScrollView aiContainer;
    private EditText urlInput;
    private WebView webView;

    private TextView aiHealthBadge;
    private TextView aiHealthDetail;
    private TextView phoneRamText;
    private TextView phoneBatteryText;
    private TextView usbTunnelHint;

    private final Runnable telemetryTick = new Runnable() {
        @Override
        public void run() {
            updateLocalTelemetry();
            probeLocalAiServer();
            mainHandler.postDelayed(this, 3000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        currentMode = prefs.getString(KEY_MODE, "monitor");
        monitorUrl = prefs.getString(KEY_MONITOR_URL, DEFAULT_USB_MONITOR_URL);

        buildUi();
        applyIncomingIntent(getIntent());
        switchMode(currentMode);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyIncomingIntent(intent);
        switchMode(currentMode);
    }

    @Override
    protected void onResume() {
        super.onResume();
        mainHandler.removeCallbacks(telemetryTick);
        mainHandler.post(telemetryTick);
    }

    @Override
    protected void onPause() {
        super.onPause();
        mainHandler.removeCallbacks(telemetryTick);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        mainHandler.removeCallbacks(telemetryTick);
        executor.shutdownNow();
    }

    private void applyIncomingIntent(Intent intent) {
        if (intent == null) return;
        String extraMode = intent.getStringExtra("mode");
        String extraUrl = intent.getStringExtra("url");
        if (extraUrl != null && !extraUrl.trim().isEmpty()) {
            monitorUrl = extraUrl.trim();
            prefs.edit().putString(KEY_MONITOR_URL, monitorUrl).apply();
            if (urlInput != null) urlInput.setText(monitorUrl);
        }
        if ("ai".equalsIgnoreCase(extraMode) || "monitor".equalsIgnoreCase(extraMode)) {
            currentMode = extraMode.toLowerCase(Locale.ROOT);
            prefs.edit().putString(KEY_MODE, currentMode).apply();
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable roundedBox(int fillColor, int strokeColor, int radiusDp) {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(fillColor);
        gd.setCornerRadius(dp(radiusDp));
        gd.setStroke(dp(1), strokeColor);
        return gd;
    }

    private void buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#09080D"));
        root.setPadding(dp(14), dp(14), dp(14), dp(10));

        // Cabeçalho com identidade Ratel Node
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(4), dp(4), dp(4), dp(10));

        TextView title = new TextView(this);
        title.setText("RATEL NODE");
        title.setTextColor(Color.parseColor("#E8A317"));
        title.setTextSize(17);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        header.addView(title, titleLp);

        TextView badge = new TextView(this);
        badge.setText("USB · ADB");
        badge.setTextColor(Color.parseColor("#86EFAC"));
        badge.setTextSize(11);
        badge.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        badge.setPadding(dp(10), dp(4), dp(10), dp(4));
        badge.setBackground(roundedBox(Color.parseColor("#14281E"), Color.parseColor("#22C55E"), 20));
        header.addView(badge);
        root.addView(header);

        // Barra de troca de modo (Monitor USB / Nó IA)
        LinearLayout tabs = new LinearLayout(this);
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        tabs.setPadding(dp(4), dp(4), dp(4), dp(4));
        tabs.setBackground(roundedBox(Color.parseColor("#13111C"), Color.parseColor("#2A2338"), 12));
        LinearLayout.LayoutParams tabsLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        tabsLp.bottomMargin = dp(12);

        tabMonitorBtn = makeTabButton("Monitor & Controle");
        tabAiBtn = makeTabButton("Nó IA Auxiliar");
        tabMonitorBtn.setOnClickListener(v -> switchMode("monitor"));
        tabAiBtn.setOnClickListener(v -> switchMode("ai"));

        LinearLayout.LayoutParams halfLp = new LinearLayout.LayoutParams(0, dp(38), 1f);
        halfLp.setMargins(dp(3), 0, dp(3), 0);
        tabs.addView(tabMonitorBtn, halfLp);
        tabs.addView(tabAiBtn, halfLp);
        root.addView(tabs, tabsLp);

        // === CONTAINER 1: MONITOR & CONTROLE (WEBVIEW SOBRE TÚNEL USB) ===
        monitorContainer = new LinearLayout(this);
        monitorContainer.setOrientation(LinearLayout.VERTICAL);

        LinearLayout urlBar = new LinearLayout(this);
        urlBar.setOrientation(LinearLayout.HORIZONTAL);
        urlBar.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams urlBarLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        urlBarLp.bottomMargin = dp(8);

        urlInput = new EditText(this);
        urlInput.setText(monitorUrl);
        urlInput.setHint("http://127.0.0.1:4791/?pin=...");
        urlInput.setSingleLine(true);
        urlInput.setTextSize(12);
        urlInput.setTextColor(Color.WHITE);
        urlInput.setHintTextColor(Color.parseColor("#88809A"));
        urlInput.setPadding(dp(10), dp(8), dp(10), dp(8));
        urlInput.setBackground(roundedBox(Color.parseColor("#14121E"), Color.parseColor("#312945"), 10));
        LinearLayout.LayoutParams inputLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        inputLp.rightMargin = dp(8);
        urlBar.addView(urlInput, inputLp);

        Button goBtn = makeActionButton("Conectar", "#E8A317", "#14110F");
        goBtn.setOnClickListener(v -> {
            String u = urlInput.getText().toString().trim();
            if (!u.isEmpty()) {
                monitorUrl = u;
                prefs.edit().putString(KEY_MONITOR_URL, monitorUrl).apply();
                webView.loadUrl(monitorUrl);
            }
        });
        urlBar.addView(goBtn, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(38)));
        monitorContainer.addView(urlBar, urlBarLp);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#09080D"));
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        webView.setWebViewClient(new WebViewClient());
        monitorContainer.addView(webView, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        root.addView(monitorContainer, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        // === CONTAINER 2: NÓ DE IA AUXILIAR (CELULAR 1) ===
        aiContainer = new ScrollView(this);
        LinearLayout aiInner = new LinearLayout(this);
        aiInner.setOrientation(LinearLayout.VERTICAL);

        // Card 1: Status do servidor de IA local (:8080)
        LinearLayout cardServer = makeCard("Servidor IA Local (Porta 8080)");
        aiHealthBadge = new TextView(this);
        aiHealthBadge.setText("Verificando servidor local...");
        aiHealthBadge.setTextColor(Color.parseColor("#FDE68A"));
        aiHealthBadge.setTextSize(14);
        aiHealthBadge.setTypeface(Typeface.DEFAULT_BOLD);
        cardServer.addView(aiHealthBadge);

        aiHealthDetail = new TextView(this);
        aiHealthDetail.setText("O Ratel PC conecta neste celular pelo cabo USB (porta 18080 -> 8080) sem gastar RAM do notebook.");
        aiHealthDetail.setTextColor(Color.parseColor("#B5ADC6"));
        aiHealthDetail.setTextSize(12.5f);
        aiHealthDetail.setPadding(0, dp(6), 0, dp(10));
        cardServer.addView(aiHealthDetail);

        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        Button openTermuxBtn = makeActionButton("Abrir Termux", "#22C55E", "#07130B");
        openTermuxBtn.setOnClickListener(v -> openTermuxApp());
        Button copyCmdBtn = makeActionButton("Copiar Comando", "#7C3AED", "#FFFFFF");
        copyCmdBtn.setOnClickListener(v -> copyTermuxCommand());

        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(0, dp(42), 1f);
        btnLp.setMargins(0, 0, dp(6), 0);
        btnRow.addView(openTermuxBtn, btnLp);
        btnRow.addView(copyCmdBtn, new LinearLayout.LayoutParams(0, dp(42), 1f));
        cardServer.addView(btnRow);

        Button testBtn = makeActionButton("Testar Saúde Agora", "#201B2E", "#F3EFFA");
        testBtn.setOnClickListener(v -> {
            probeLocalAiServer();
            Toast.makeText(this, "Verificando servidor local :8080...", Toast.LENGTH_SHORT).show();
        });
        LinearLayout.LayoutParams testLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(40));
        testLp.topMargin = dp(8);
        cardServer.addView(testBtn, testLp);
        aiInner.addView(cardServer);

        // Card 2: Telemetria do Celular (RAM + Bateria + Temperatura)
        LinearLayout cardHw = makeCard("Telemetria deste Celular");
        phoneRamText = new TextView(this);
        phoneRamText.setTextColor(Color.WHITE);
        phoneRamText.setTextSize(13.5f);
        cardHw.addView(phoneRamText);

        phoneBatteryText = new TextView(this);
        phoneBatteryText.setTextColor(Color.parseColor("#B5ADC6"));
        phoneBatteryText.setTextSize(13);
        phoneBatteryText.setPadding(0, dp(6), 0, 0);
        cardHw.addView(phoneBatteryText);
        aiInner.addView(cardHw);

        // Card 3: Guia rápido USB
        LinearLayout cardGuide = makeCard("Conexão USB com o Ratel PC");
        usbTunnelHint = new TextView(this);
        usbTunnelHint.setText(
                "1. Mantenha este celular plugado no USB com Depuração USB ativa.\n" +
                "2. No Ratel PC, clique na pílula de tokens -> Escanear Celulares USB -> Usar como IA Auxiliar.\n" +
                "3. O Ratel cria o túnel USB automaticamente (0 MB RAM usada no PC para checkpoints e Obsidian)."
        );
        usbTunnelHint.setTextColor(Color.parseColor("#B5ADC6"));
        usbTunnelHint.setTextSize(12.5f);
        cardGuide.addView(usbTunnelHint);
        aiInner.addView(cardGuide);

        aiContainer.addView(aiInner);
        root.addView(aiContainer, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);
    }

    private LinearLayout makeCard(String heading) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(15), dp(14), dp(15), dp(14));
        card.setBackground(roundedBox(Color.parseColor("#14111F"), Color.parseColor("#2E2445"), 16));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(12);
        card.setLayoutParams(lp);

        TextView h = new TextView(this);
        h.setText(heading);
        h.setTextColor(Color.parseColor("#E8A317"));
        h.setTextSize(13);
        h.setTypeface(Typeface.DEFAULT_BOLD);
        h.setPadding(0, 0, 0, dp(8));
        card.addView(h);
        return card;
    }

    private Button makeTabButton(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(13);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setPadding(dp(8), 0, dp(8), 0);
        return b;
    }

    private Button makeActionButton(String label, String bgHex, String fgHex) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(12.5f);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(Color.parseColor(fgHex));
        b.setBackground(roundedBox(Color.parseColor(bgHex), Color.parseColor(bgHex), 10));
        b.setPadding(dp(12), 0, dp(12), 0);
        return b;
    }

    private void switchMode(String mode) {
        currentMode = "ai".equals(mode) ? "ai" : "monitor";
        prefs.edit().putString(KEY_MODE, currentMode).apply();

        boolean isMonitor = "monitor".equals(currentMode);
        monitorContainer.setVisibility(isMonitor ? View.VISIBLE : View.GONE);
        aiContainer.setVisibility(isMonitor ? View.GONE : View.VISIBLE);

        tabMonitorBtn.setBackground(roundedBox(
                Color.parseColor(isMonitor ? "#E8A317" : "#13111C"),
                Color.parseColor(isMonitor ? "#E8A317" : "#13111C"), 9));
        tabMonitorBtn.setTextColor(Color.parseColor(isMonitor ? "#14110F" : "#A69BB8"));

        tabAiBtn.setBackground(roundedBox(
                Color.parseColor(!isMonitor ? "#7C3AED" : "#13111C"),
                Color.parseColor(!isMonitor ? "#A855F7" : "#13111C"), 9));
        tabAiBtn.setTextColor(Color.parseColor(!isMonitor ? "#FFFFFF" : "#A69BB8"));

        if (isMonitor) {
            urlInput.setText(monitorUrl);
            webView.loadUrl(monitorUrl);
        } else {
            updateLocalTelemetry();
            probeLocalAiServer();
        }
    }

    private void updateLocalTelemetry() {
        ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        if (am != null) {
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            double totalGb = mi.totalMem / (1024.0 * 1024.0 * 1024.0);
            double availGb = mi.availMem / (1024.0 * 1024.0 * 1024.0);
            double usedGb = Math.max(0, totalGb - availGb);
            phoneRamText.setText(String.format(Locale.US,
                    "RAM do Celular: %.2f GB usados / %.2f GB totais (%.2f GB livres)",
                    usedGb, totalGb, availGb));
        }

        Intent bat = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (bat != null) {
            int level = bat.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = bat.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            int pct = scale > 0 ? Math.round((level * 100f) / scale) : level;
            float tempC = bat.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10f;
            int plugged = bat.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
            String plugStr = plugged == BatteryManager.BATTERY_PLUGGED_USB ? "Cabo USB conectado"
                    : plugged == BatteryManager.BATTERY_PLUGGED_AC ? "Carregador AC"
                    : "Na bateria";
            phoneBatteryText.setText(String.format(Locale.US,
                    "Bateria: %d%% · Temp: %.1f°C · %s", pct, tempC, plugStr));
        }
    }

    private void probeLocalAiServer() {
        executor.execute(() -> {
            String status = null;
            if (checkEndpoint("http://127.0.0.1:8080/health")) {
                status = "ONLINE · llama-server (:8080)";
            } else if (checkEndpoint("http://127.0.0.1:11434/api/tags")) {
                status = "ONLINE · Ollama (:11434)";
            }
            final String finalStatus = status;
            mainHandler.post(() -> {
                if (finalStatus != null) {
                    aiHealthBadge.setText("🟢 " + finalStatus);
                    aiHealthBadge.setTextColor(Color.parseColor("#4ADE80"));
                    aiHealthDetail.setText("Servidor IA auxiliar pronto! O Ratel no PC já pode enviar checkpoints e curadoria pelo cabo USB.");
                } else {
                    aiHealthBadge.setText("🟡 Aguardando servidor IA na porta 8080");
                    aiHealthBadge.setTextColor(Color.parseColor("#FDE68A"));
                    aiHealthDetail.setText("Toque em 'Copiar Comando', abra o Termux e cole para subir o llama-server leve neste celular.");
                }
            });
        });
    }

    private boolean checkEndpoint(String urlStr) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(1200);
            conn.setReadTimeout(1200);
            conn.setRequestMethod("GET");
            return conn.getResponseCode() >= 200 && conn.getResponseCode() < 300;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void copyTermuxCommand() {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null) {
            cm.setPrimaryClip(ClipData.newPlainText("Ratel Termux", TERMUX_CMD));
            Toast.makeText(this, "Comando do llama-server copiado!", Toast.LENGTH_SHORT).show();
        }
    }

    private void openTermuxApp() {
        Intent launch = getPackageManager().getLaunchIntentForPackage("com.termux");
        if (launch != null) {
            startActivity(launch);
        } else {
            Toast.makeText(this, "Instale o Termux pelo F-Droid para rodar o modelo leve.", Toast.LENGTH_LONG).show();
        }
    }
}
