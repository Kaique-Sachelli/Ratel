package com.ratel.node;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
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
 * Ratel Node 2.0 — App Android Oficial (Design Ultraleve, 0% CPU extra)
 * Conecta celulares ao Ratel PC via Cabo USB (ADB) ou LAN:
 *  - Monitor & Controle (Celular 2): painel ao vivo via túnel USB 127.0.0.1:4791
 *  - Nó IA Auxiliar (Celular 1): saúde do llama-server :8080 + telemetria RAM/Bateria/Temperatura
 */
public class MainActivity extends Activity {

    private static final String PREFS_NAME = "ratel_node_prefs";
    private static final String KEY_MODE = "mode";
    private static final String KEY_MONITOR_URL = "monitor_url";
    private static final String DEFAULT_USB_MONITOR_URL = "http://127.0.0.1:4791";

    private static final String TERMUX_CMD =
            "~/llama.cpp/build/bin/llama-server -m ~/models/qwen2.5-1.5b.gguf --host 0.0.0.0 --port 8080 -c 4096 -t 4";

    // Paleta Ratel 2.0 (Obsidiana + Dourado Mel + Esmeralda + Violeta)
    private static final int C_BG          = Color.parseColor("#07060C");
    private static final int C_SURFACE     = Color.parseColor("#110F1A");
    private static final int C_SURFACE_ALT = Color.parseColor("#171426");
    private static final int C_TILE        = Color.parseColor("#0D0B15");
    private static final int C_BORDER      = Color.parseColor("#262138");
    private static final int C_GOLD        = Color.parseColor("#F59E0B");
    private static final int C_GOLD_DEEP   = Color.parseColor("#D97706");
    private static final int C_GREEN       = Color.parseColor("#22C55E");
    private static final int C_GREEN_SOFT  = Color.parseColor("#86EFAC");
    private static final int C_PURPLE      = Color.parseColor("#8B5CF6");
    private static final int C_PURPLE_DEEP = Color.parseColor("#6D28D9");
    private static final int C_CORAL       = Color.parseColor("#F43F5E");
    private static final int C_TEXT        = Color.parseColor("#F5F2FA");
    private static final int C_MUTED       = Color.parseColor("#A39AB8");

    private SharedPreferences prefs;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private String currentMode = "monitor";
    private String monitorUrl = DEFAULT_USB_MONITOR_URL;
    private boolean urlEditorVisible = false;

    private TextView headerStatusPill;
    private Button tabMonitorBtn;
    private Button tabAiBtn;
    private LinearLayout monitorContainer;
    private ScrollView aiContainer;

    // Monitor Views
    private TextView compactUrlLabel;
    private LinearLayout urlEditorRow;
    private EditText urlInput;
    private WebView webView;
    private LinearLayout offlineOverlay;
    private TextView offlineDetailText;

    // AI Node Views
    private TextView aiStatusDot;
    private TextView aiHealthBadge;
    private TextView aiLatencyPill;
    private TextView aiHealthDetail;
    private TextView ramBigValue;
    private TextView ramSubText;
    private View ramBarFill;
    private TextView batBigValue;
    private TextView batSubText;
    private TextView tempBigValue;
    private TextView tempSubText;

    private final Runnable telemetryTick = new Runnable() {
        @Override
        public void run() {
            if ("ai".equals(currentMode)) {
                updateLocalTelemetry();
                probeLocalAiServer();
            }
            mainHandler.postDelayed(this, 4000);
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
            if (compactUrlLabel != null) compactUrlLabel.setText(shortUrl(monitorUrl));
        }
        if ("ai".equalsIgnoreCase(extraMode) || "monitor".equalsIgnoreCase(extraMode)) {
            currentMode = extraMode.toLowerCase(Locale.ROOT);
            prefs.edit().putString(KEY_MODE, currentMode).apply();
        }
    }

    private String shortUrl(String url) {
        if (url == null) return DEFAULT_USB_MONITOR_URL;
        int q = url.indexOf('?');
        String base = q > 0 ? url.substring(0, q) : url;
        return base.replace("http://", "").replace("https://", "");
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

    private GradientDrawable gradientBox(int startColor, int endColor, int strokeColor, int radiusDp) {
        GradientDrawable gd = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                new int[]{startColor, endColor}
        );
        gd.setCornerRadius(dp(radiusDp));
        if (strokeColor != 0) gd.setStroke(dp(1), strokeColor);
        return gd;
    }

    private Drawable rippleButton(int startColor, int endColor, int strokeColor, int radiusDp) {
        GradientDrawable content = gradientBox(startColor, endColor, strokeColor, radiusDp);
        return new RippleDrawable(ColorStateList.valueOf(Color.parseColor("#33FFFFFF")), content, null);
    }

    private void buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(C_BG);
        root.setPadding(dp(16), dp(14), dp(16), dp(12));

        // === CABEÇALHO COMPACTO COM ÍCONE OFICIAL RATEL ===
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams headerLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        headerLp.bottomMargin = dp(12);

        FrameLayout logoBadge = new FrameLayout(this);
        logoBadge.setBackground(roundedBox(Color.parseColor("#1D1710"), Color.parseColor("#4D3A16"), 12));
        logoBadge.setPadding(dp(5), dp(5), dp(5), dp(5));
        ImageView logoImg = new ImageView(this);
        logoImg.setImageResource(R.mipmap.ic_launcher);
        logoImg.setScaleType(ImageView.ScaleType.FIT_CENTER);
        logoBadge.addView(logoImg, new FrameLayout.LayoutParams(dp(26), dp(26), Gravity.CENTER));
        LinearLayout.LayoutParams logoLp = new LinearLayout.LayoutParams(dp(38), dp(38));
        logoLp.rightMargin = dp(10);
        header.addView(logoBadge, logoLp);

        LinearLayout titleCol = new LinearLayout(this);
        titleCol.setOrientation(LinearLayout.VERTICAL);
        TextView title = new TextView(this);
        title.setText("RATEL NODE");
        title.setTextColor(C_TEXT);
        title.setTextSize(16);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setLetterSpacing(0.06f);
        titleCol.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("CONEXÃO AUXILIAR · USB / LAN");
        subtitle.setTextColor(C_MUTED);
        subtitle.setTextSize(10);
        subtitle.setTypeface(Typeface.MONOSPACE);
        titleCol.addView(subtitle);

        header.addView(titleCol, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        headerStatusPill = new TextView(this);
        headerStatusPill.setText("● USB ADB");
        headerStatusPill.setTextColor(C_GREEN_SOFT);
        headerStatusPill.setTextSize(10.5f);
        headerStatusPill.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        headerStatusPill.setPadding(dp(10), dp(5), dp(10), dp(5));
        headerStatusPill.setBackground(roundedBox(Color.parseColor("#0F241A"), Color.parseColor("#22C55E"), 20));
        header.addView(headerStatusPill);
        root.addView(header, headerLp);

        // === SELETOR DE MODO EM PÍLULA SEGMENTADA ===
        LinearLayout tabs = new LinearLayout(this);
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        tabs.setPadding(dp(4), dp(4), dp(4), dp(4));
        tabs.setBackground(roundedBox(C_SURFACE, C_BORDER, 14));
        LinearLayout.LayoutParams tabsLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        tabsLp.bottomMargin = dp(12);

        tabMonitorBtn = makeTabButton("Monitor PC");
        tabAiBtn = makeTabButton("Nó IA Auxiliar");
        tabMonitorBtn.setOnClickListener(v -> switchMode("monitor"));
        tabAiBtn.setOnClickListener(v -> switchMode("ai"));

        LinearLayout.LayoutParams halfLp = new LinearLayout.LayoutParams(0, dp(40), 1f);
        halfLp.setMargins(dp(2), 0, dp(2), 0);
        tabs.addView(tabMonitorBtn, halfLp);
        tabs.addView(tabAiBtn, halfLp);
        root.addView(tabs, tabsLp);

        // === CONTAINER 1: MONITOR & CONTROLE (CELULAR 2) ===
        monitorContainer = new LinearLayout(this);
        monitorContainer.setOrientation(LinearLayout.VERTICAL);

        // Barra compacta de conexão (URL retrátil para dar espaço máximo ao painel)
        LinearLayout compactBar = new LinearLayout(this);
        compactBar.setOrientation(LinearLayout.HORIZONTAL);
        compactBar.setGravity(Gravity.CENTER_VERTICAL);
        compactBar.setPadding(dp(12), dp(7), dp(8), dp(7));
        compactBar.setBackground(roundedBox(C_SURFACE, C_BORDER, 12));
        LinearLayout.LayoutParams compactBarLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        compactBarLp.bottomMargin = dp(8);

        compactUrlLabel = new TextView(this);
        compactUrlLabel.setText(shortUrl(monitorUrl));
        compactUrlLabel.setTextColor(C_MUTED);
        compactUrlLabel.setTextSize(11.5f);
        compactUrlLabel.setTypeface(Typeface.MONOSPACE);
        compactUrlLabel.setSingleLine(true);
        compactUrlLabel.setEllipsize(TextUtils.TruncateAt.END);
        compactBar.addView(compactUrlLabel, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        Button reloadBtn = makeCompactIconBtn("↻");
        reloadBtn.setOnClickListener(v -> loadMonitorUrl());
        LinearLayout.LayoutParams iconLp = new LinearLayout.LayoutParams(dp(34), dp(30));
        iconLp.rightMargin = dp(6);
        compactBar.addView(reloadBtn, iconLp);

        Button editUrlBtn = makeCompactIconBtn("⚙");
        editUrlBtn.setOnClickListener(v -> {
            urlEditorVisible = !urlEditorVisible;
            urlEditorRow.setVisibility(urlEditorVisible ? View.VISIBLE : View.GONE);
        });
        compactBar.addView(editUrlBtn, new LinearLayout.LayoutParams(dp(34), dp(30)));
        monitorContainer.addView(compactBar, compactBarLp);

        // Editor retrátil de endereço
        urlEditorRow = new LinearLayout(this);
        urlEditorRow.setOrientation(LinearLayout.HORIZONTAL);
        urlEditorRow.setGravity(Gravity.CENTER_VERTICAL);
        urlEditorRow.setVisibility(View.GONE);
        LinearLayout.LayoutParams editorLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        editorLp.bottomMargin = dp(8);

        urlInput = new EditText(this);
        urlInput.setText(monitorUrl);
        urlInput.setHint("http://127.0.0.1:4791/?pin=...");
        urlInput.setSingleLine(true);
        urlInput.setTextSize(12);
        urlInput.setTextColor(C_TEXT);
        urlInput.setHintTextColor(Color.parseColor("#6F6785"));
        urlInput.setPadding(dp(12), dp(9), dp(12), dp(9));
        urlInput.setBackground(roundedBox(C_SURFACE_ALT, Color.parseColor("#3B3254"), 11));
        LinearLayout.LayoutParams inputLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        inputLp.rightMargin = dp(8);
        urlEditorRow.addView(urlInput, inputLp);

        Button goBtn = makePrimaryButton("Conectar", C_GOLD, C_GOLD_DEEP, Color.parseColor("#14100B"));
        goBtn.setOnClickListener(v -> {
            String u = urlInput.getText().toString().trim();
            if (!u.isEmpty()) {
                monitorUrl = u;
                prefs.edit().putString(KEY_MONITOR_URL, monitorUrl).apply();
                compactUrlLabel.setText(shortUrl(monitorUrl));
                urlEditorVisible = false;
                urlEditorRow.setVisibility(View.GONE);
                loadMonitorUrl();
            }
        });
        urlEditorRow.addView(goBtn, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(40)));
        monitorContainer.addView(urlEditorRow, editorLp);

        // Moldura arredondada do Monitor WebView + Fallback elegante quando desconectado
        FrameLayout webFrame = new FrameLayout(this);
        webFrame.setBackground(roundedBox(C_SURFACE, C_BORDER, 16));
        webFrame.setPadding(dp(2), dp(2), dp(2), dp(2));

        webView = new WebView(this);
        webView.setBackgroundColor(C_BG);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (offlineOverlay.getVisibility() != View.VISIBLE) {
                    setHeaderPill("● MONITOR LIVE", C_GREEN_SOFT, "#0F241A", "#22C55E");
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    showMonitorOffline("Não foi possível alcançar " + shortUrl(monitorUrl) +
                            ".\nConecte o cabo USB e toque em 'Usar como Monitor (USB)' no Ratel PC.");
                }
            }
        });
        webFrame.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        // Overlay nativo limpo quando o túnel USB ainda não foi iniciado
        offlineOverlay = new LinearLayout(this);
        offlineOverlay.setOrientation(LinearLayout.VERTICAL);
        offlineOverlay.setGravity(Gravity.CENTER);
        offlineOverlay.setBackgroundColor(C_BG);
        offlineOverlay.setPadding(dp(24), dp(24), dp(24), dp(24));
        offlineOverlay.setVisibility(View.GONE);

        TextView offTitle = new TextView(this);
        offTitle.setText("Aguardando túnel USB do Ratel PC");
        offTitle.setTextColor(C_TEXT);
        offTitle.setTextSize(16);
        offTitle.setTypeface(Typeface.DEFAULT_BOLD);
        offTitle.setGravity(Gravity.CENTER);
        offlineOverlay.addView(offTitle);

        offlineDetailText = new TextView(this);
        offlineDetailText.setTextColor(C_MUTED);
        offlineDetailText.setTextSize(12.5f);
        offlineDetailText.setGravity(Gravity.CENTER);
        offlineDetailText.setPadding(0, dp(8), 0, dp(18));
        offlineOverlay.addView(offlineDetailText);

        Button retryBtn = makePrimaryButton("Tentar Reconectar", C_GOLD, C_GOLD_DEEP, Color.parseColor("#14100B"));
        retryBtn.setOnClickListener(v -> loadMonitorUrl());
        offlineOverlay.addView(retryBtn, new LinearLayout.LayoutParams(dp(200), dp(42)));

        webFrame.addView(offlineOverlay, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        monitorContainer.addView(webFrame, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        root.addView(monitorContainer, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        // === CONTAINER 2: NÓ DE IA AUXILIAR (CELULAR 1) ===
        aiContainer = new ScrollView(this);
        aiContainer.setVerticalScrollBarEnabled(false);
        LinearLayout aiInner = new LinearLayout(this);
        aiInner.setOrientation(LinearLayout.VERTICAL);

        // Card 1: Hero do Servidor IA Local (:8080)
        LinearLayout cardServer = makeHeroCard("SERVIDOR IA AUXILIAR · PORTA 8080");

        LinearLayout statusRow = new LinearLayout(this);
        statusRow.setOrientation(LinearLayout.HORIZONTAL);
        statusRow.setGravity(Gravity.CENTER_VERTICAL);

        aiStatusDot = new TextView(this);
        aiStatusDot.setText("●");
        aiStatusDot.setTextSize(14);
        aiStatusDot.setTextColor(C_GOLD);
        aiStatusDot.setPadding(0, 0, dp(7), 0);
        statusRow.addView(aiStatusDot);

        aiHealthBadge = new TextView(this);
        aiHealthBadge.setText("Verificando servidor local…");
        aiHealthBadge.setTextColor(C_TEXT);
        aiHealthBadge.setTextSize(15);
        aiHealthBadge.setTypeface(Typeface.DEFAULT_BOLD);
        statusRow.addView(aiHealthBadge, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        aiLatencyPill = new TextView(this);
        aiLatencyPill.setText("STANDBY");
        aiLatencyPill.setTextColor(Color.parseColor("#FDE68A"));
        aiLatencyPill.setTextSize(10);
        aiLatencyPill.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        aiLatencyPill.setPadding(dp(8), dp(3), dp(8), dp(3));
        aiLatencyPill.setBackground(roundedBox(Color.parseColor("#261D0D"), Color.parseColor("#6B4E16"), 20));
        statusRow.addView(aiLatencyPill);
        cardServer.addView(statusRow);

        aiHealthDetail = new TextView(this);
        aiHealthDetail.setText("Processa checkpoints, memórias do Obsidian e chat diretor fora do seu notebook via USB.");
        aiHealthDetail.setTextColor(C_MUTED);
        aiHealthDetail.setTextSize(12.5f);
        aiHealthDetail.setLineSpacing(dp(2), 1f);
        aiHealthDetail.setPadding(0, dp(8), 0, dp(14));
        cardServer.addView(aiHealthDetail);

        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        Button openTermuxBtn = makePrimaryButton("▶ Abrir Termux", C_GREEN, Color.parseColor("#16A34A"), Color.parseColor("#04140A"));
        openTermuxBtn.setOnClickListener(v -> openTermuxApp());
        Button copyCmdBtn = makePrimaryButton("Copiar Comando", C_PURPLE, C_PURPLE_DEEP, Color.WHITE);
        copyCmdBtn.setOnClickListener(v -> copyTermuxCommand());

        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(0, dp(44), 1f);
        btnLp.setMargins(0, 0, dp(8), 0);
        btnRow.addView(openTermuxBtn, btnLp);
        btnRow.addView(copyCmdBtn, new LinearLayout.LayoutParams(0, dp(44), 1f));
        cardServer.addView(btnRow);

        Button testBtn = makeOutlineButton("↻ Testar Saúde do Servidor Agora");
        testBtn.setOnClickListener(v -> {
            probeLocalAiServer();
            Toast.makeText(this, "Verificando servidor local :8080…", Toast.LENGTH_SHORT).show();
        });
        LinearLayout.LayoutParams testLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(40));
        testLp.topMargin = dp(8);
        cardServer.addView(testBtn, testLp);
        aiInner.addView(cardServer);

        // Card 2: Telemetria Visual do Aparelho (Barra de RAM + Grid Bateria / Temperatura)
        LinearLayout cardHw = makeStandardCard("SAÚDE DESTE APARELHO");

        LinearLayout ramHead = new LinearLayout(this);
        ramHead.setOrientation(LinearLayout.HORIZONTAL);
        ramHead.setGravity(Gravity.BOTTOM);
        ramBigValue = new TextView(this);
        ramBigValue.setText("-- GB livres");
        ramBigValue.setTextColor(C_TEXT);
        ramBigValue.setTextSize(20);
        ramBigValue.setTypeface(Typeface.DEFAULT_BOLD);
        ramHead.addView(ramBigValue, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        ramSubText = new TextView(this);
        ramSubText.setText("RAM");
        ramSubText.setTextColor(C_MUTED);
        ramSubText.setTextSize(11.5f);
        ramSubText.setTypeface(Typeface.MONOSPACE);
        ramHead.addView(ramSubText);
        cardHw.addView(ramHead);

        // Barra horizontal nativa de uso de RAM (zero CPU!)
        FrameLayout ramTrack = new FrameLayout(this);
        ramTrack.setBackground(roundedBox(Color.parseColor("#1D192B"), Color.parseColor("#2B243F"), 8));
        ramBarFill = new View(this);
        ramBarFill.setBackground(roundedBox(C_GREEN, C_GREEN, 8));
        ramTrack.addView(ramBarFill, new FrameLayout.LayoutParams(dp(40), FrameLayout.LayoutParams.MATCH_PARENT));
        LinearLayout.LayoutParams trackLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(9));
        trackLp.topMargin = dp(8);
        trackLp.bottomMargin = dp(12);
        cardHw.addView(ramTrack, trackLp);

        // 2 Tiles lado a lado: Bateria + Temperatura
        LinearLayout kpiRow = new LinearLayout(this);
        kpiRow.setOrientation(LinearLayout.HORIZONTAL);

        LinearLayout batTile = makeKpiTile("BATERIA");
        batBigValue = new TextView(this);
        batBigValue.setText("--%");
        batBigValue.setTextColor(C_GOLD);
        batBigValue.setTextSize(19);
        batBigValue.setTypeface(Typeface.DEFAULT_BOLD);
        batTile.addView(batBigValue);
        batSubText = new TextView(this);
        batSubText.setText("Verificando…");
        batSubText.setTextColor(C_MUTED);
        batSubText.setTextSize(11);
        batTile.addView(batSubText);

        LinearLayout tempTile = makeKpiTile("TEMPERATURA");
        tempBigValue = new TextView(this);
        tempBigValue.setText("--°C");
        tempBigValue.setTextColor(C_GREEN_SOFT);
        tempBigValue.setTextSize(19);
        tempBigValue.setTypeface(Typeface.DEFAULT_BOLD);
        tempTile.addView(tempBigValue);
        tempSubText = new TextView(this);
        tempSubText.setText("Térmica ideal");
        tempSubText.setTextColor(C_MUTED);
        tempSubText.setTextSize(11);
        tempTile.addView(tempSubText);

        LinearLayout.LayoutParams tileLeftLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        tileLeftLp.rightMargin = dp(8);
        kpiRow.addView(batTile, tileLeftLp);
        kpiRow.addView(tempTile, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        cardHw.addView(kpiRow);
        aiInner.addView(cardHw);

        // Card 3: Checklist visual em 3 passos
        LinearLayout cardGuide = makeStandardCard("COMO ATIVAR NO RATEL PC");
        cardGuide.addView(makeStepRow("1", "Mantenha este celular no cabo USB com Depuração USB ligada."));
        cardGuide.addView(makeStepRow("2", "Copie o comando acima e execute no Termux para subir a porta :8080."));
        cardGuide.addView(makeStepRow("3", "No Ratel PC, clique em tokens → Escanear USB → Usar como IA Auxiliar."));
        aiInner.addView(cardGuide);

        aiContainer.addView(aiInner);
        root.addView(aiContainer, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);
    }

    private LinearLayout makeHeroCard(String eyebrow) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(15), dp(16), dp(15));
        card.setBackground(gradientBox(C_SURFACE_ALT, C_SURFACE, Color.parseColor("#3D2E63"), 18));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(12);
        card.setLayoutParams(lp);

        TextView h = new TextView(this);
        h.setText(eyebrow);
        h.setTextColor(Color.parseColor("#C4B5FD"));
        h.setTextSize(10.5f);
        h.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        h.setLetterSpacing(0.1f);
        h.setPadding(0, 0, 0, dp(8));
        card.addView(h);
        return card;
    }

    private LinearLayout makeStandardCard(String eyebrow) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(15), dp(16), dp(15));
        card.setBackground(roundedBox(C_SURFACE, C_BORDER, 18));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(12);
        card.setLayoutParams(lp);

        TextView h = new TextView(this);
        h.setText(eyebrow);
        h.setTextColor(C_GOLD);
        h.setTextSize(10.5f);
        h.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        h.setLetterSpacing(0.1f);
        h.setPadding(0, 0, 0, dp(10));
        card.addView(h);
        return card;
    }

    private LinearLayout makeKpiTile(String label) {
        LinearLayout tile = new LinearLayout(this);
        tile.setOrientation(LinearLayout.VERTICAL);
        tile.setPadding(dp(12), dp(11), dp(12), dp(11));
        tile.setBackground(roundedBox(C_TILE, Color.parseColor("#231E33"), 13));

        TextView l = new TextView(this);
        l.setText(label);
        l.setTextColor(Color.parseColor("#8A81A0"));
        l.setTextSize(9.5f);
        l.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        l.setLetterSpacing(0.08f);
        l.setPadding(0, 0, 0, dp(4));
        tile.addView(l);
        return tile;
    }

    private LinearLayout makeStepRow(String num, String text) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        rowLp.bottomMargin = dp(8);
        row.setLayoutParams(rowLp);

        TextView badge = new TextView(this);
        badge.setText(num);
        badge.setTextColor(C_GREEN_SOFT);
        badge.setTextSize(11);
        badge.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        badge.setGravity(Gravity.CENTER);
        badge.setBackground(roundedBox(Color.parseColor("#11261B"), Color.parseColor("#22C55E"), 12));
        LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(dp(22), dp(22));
        bLp.rightMargin = dp(10);
        row.addView(badge, bLp);

        TextView txt = new TextView(this);
        txt.setText(text);
        txt.setTextColor(C_MUTED);
        txt.setTextSize(12.2f);
        txt.setLineSpacing(dp(2), 1f);
        row.addView(txt, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        return row;
    }

    private Button makeTabButton(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(13);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setStateListAnimator(null);
        b.setPadding(dp(8), 0, dp(8), 0);
        return b;
    }

    private Button makePrimaryButton(String label, int startColor, int endColor, int fgColor) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(13);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(fgColor);
        b.setStateListAnimator(null);
        b.setBackground(rippleButton(startColor, endColor, 0, 12));
        b.setPadding(dp(12), 0, dp(12), 0);
        return b;
    }

    private Button makeOutlineButton(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(12.5f);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(C_TEXT);
        b.setStateListAnimator(null);
        b.setBackground(rippleButton(Color.parseColor("#181426"), Color.parseColor("#141120"), Color.parseColor("#352C4F"), 11));
        b.setPadding(dp(12), 0, dp(12), 0);
        return b;
    }

    private Button makeCompactIconBtn(String icon) {
        Button b = new Button(this);
        b.setText(icon);
        b.setTextColor(C_TEXT);
        b.setTextSize(14);
        b.setStateListAnimator(null);
        b.setPadding(0, 0, 0, 0);
        b.setBackground(rippleButton(Color.parseColor("#1B172B"), Color.parseColor("#151223"), Color.parseColor("#312949"), 9));
        return b;
    }

    private void setHeaderPill(String text, int fg, String bgHex, String strokeHex) {
        headerStatusPill.setText(text);
        headerStatusPill.setTextColor(fg);
        headerStatusPill.setBackground(roundedBox(Color.parseColor(bgHex), Color.parseColor(strokeHex), 20));
    }

    private void loadMonitorUrl() {
        offlineOverlay.setVisibility(View.GONE);
        setHeaderPill("● CONECTANDO", Color.parseColor("#FDE68A"), "#241C0E", "#B45309");
        webView.loadUrl(monitorUrl);
    }

    private void showMonitorOffline(String message) {
        offlineDetailText.setText(message);
        offlineOverlay.setVisibility(View.VISIBLE);
        setHeaderPill("● STANDBY USB", Color.parseColor("#FDE68A"), "#241C0E", "#B45309");
    }

    private void switchMode(String mode) {
        currentMode = "ai".equals(mode) ? "ai" : "monitor";
        prefs.edit().putString(KEY_MODE, currentMode).apply();

        boolean isMonitor = "monitor".equals(currentMode);
        monitorContainer.setVisibility(isMonitor ? View.VISIBLE : View.GONE);
        aiContainer.setVisibility(isMonitor ? View.GONE : View.VISIBLE);

        if (isMonitor) {
            tabMonitorBtn.setBackground(rippleButton(C_GOLD, C_GOLD_DEEP, 0, 10));
            tabMonitorBtn.setTextColor(Color.parseColor("#14100B"));
            tabAiBtn.setBackgroundColor(Color.TRANSPARENT);
            tabAiBtn.setTextColor(C_MUTED);
        } else {
            tabMonitorBtn.setBackgroundColor(Color.TRANSPARENT);
            tabMonitorBtn.setTextColor(C_MUTED);
            tabAiBtn.setBackground(rippleButton(C_PURPLE, C_PURPLE_DEEP, Color.parseColor("#A78BFA"), 10));
            tabAiBtn.setTextColor(Color.WHITE);
        }

        if (isMonitor) {
            urlInput.setText(monitorUrl);
            compactUrlLabel.setText(shortUrl(monitorUrl));
            loadMonitorUrl();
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
            int usedPct = totalGb > 0 ? Math.min(100, (int) Math.round((usedGb / totalGb) * 100.0)) : 0;

            ramBigValue.setText(String.format(Locale.US, "%.2f GB livres", availGb));
            ramSubText.setText(String.format(Locale.US, "%.1f / %.1f GB (%d%%)", usedGb, totalGb, usedPct));

            int barColor = usedPct >= 85 ? C_CORAL : (usedPct >= 70 ? C_GOLD : C_GREEN);
            ramBarFill.setBackground(roundedBox(barColor, barColor, 8));
            View parent = (View) ramBarFill.getParent();
            if (parent != null) {
                parent.post(() -> {
                    int trackW = parent.getWidth();
                    if (trackW > 0) {
                        int fillW = Math.max(dp(10), (trackW * usedPct) / 100);
                        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) ramBarFill.getLayoutParams();
                        lp.width = fillW;
                        ramBarFill.setLayoutParams(lp);
                    }
                });
            }
        }

        Intent bat = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (bat != null) {
            int level = bat.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = bat.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            int pct = scale > 0 ? Math.round((level * 100f) / scale) : level;
            float tempC = bat.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10f;
            int plugged = bat.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
            String plugStr = plugged == BatteryManager.BATTERY_PLUGGED_USB ? "Cabo USB ativo"
                    : plugged == BatteryManager.BATTERY_PLUGGED_AC ? "Carregador AC"
                    : "Na bateria";

            batBigValue.setText(pct + "%");
            batBigValue.setTextColor(pct <= 20 ? C_CORAL : (pct <= 45 ? C_GOLD : C_GREEN_SOFT));
            batSubText.setText(plugStr);

            tempBigValue.setText(String.format(Locale.US, "%.1f°C", tempC));
            if (tempC >= 43f) {
                tempBigValue.setTextColor(C_CORAL);
                tempSubText.setText("Quente · reduza carga");
            } else if (tempC >= 37f) {
                tempBigValue.setTextColor(C_GOLD);
                tempSubText.setText("Morna · normal");
            } else {
                tempBigValue.setTextColor(C_GREEN_SOFT);
                tempSubText.setText("Térmica ideal");
            }
        }
    }

    private void probeLocalAiServer() {
        executor.execute(() -> {
            long t0 = System.currentTimeMillis();
            String status = null;
            if (checkEndpoint("http://127.0.0.1:8080/health")) {
                status = "ONLINE · llama-server";
            } else if (checkEndpoint("http://127.0.0.1:11434/api/tags")) {
                status = "ONLINE · Ollama";
            }
            final long ms = Math.max(1, System.currentTimeMillis() - t0);
            final String finalStatus = status;
            mainHandler.post(() -> {
                if (finalStatus != null) {
                    aiStatusDot.setTextColor(C_GREEN);
                    aiHealthBadge.setText(finalStatus);
                    aiLatencyPill.setText(ms + " ms");
                    aiLatencyPill.setTextColor(C_GREEN_SOFT);
                    aiLatencyPill.setBackground(roundedBox(Color.parseColor("#0F241A"), Color.parseColor("#22C55E"), 20));
                    aiHealthDetail.setText("Pronto! O Ratel PC já pode desviar checkpoints e memórias para este celular via USB.");
                    if ("ai".equals(currentMode)) {
                        setHeaderPill("● IA ONLINE", C_GREEN_SOFT, "#0F241A", "#22C55E");
                    }
                } else {
                    aiStatusDot.setTextColor(C_GOLD);
                    aiHealthBadge.setText("Aguardando porta :8080");
                    aiLatencyPill.setText("STANDBY");
                    aiLatencyPill.setTextColor(Color.parseColor("#FDE68A"));
                    aiLatencyPill.setBackground(roundedBox(Color.parseColor("#261D0D"), Color.parseColor("#6B4E16"), 20));
                    aiHealthDetail.setText("Toque em 'Copiar Comando', abra o Termux e cole para subir o llama-server leve neste celular.");
                    if ("ai".equals(currentMode)) {
                        setHeaderPill("● STANDBY IA", Color.parseColor("#FDE68A"), "#241C0E", "#B45309");
                    }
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
