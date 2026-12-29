package tw.mars.pgs;

import android.app.AlertDialog;
import android.text.InputFilter;
import android.text.InputType;
import android.widget.EditText;
import java.util.Calendar;
import java.util.Locale;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bound to the host Activity. The web game owns all save parsing and writes. */
@CapacitorPlugin(name = "MarsPlay")
public final class MarsPlayPlugin extends Plugin {
    private PlayHost host;
    private boolean minor;
    private boolean dialogOpen;

    private boolean mixed() {
        return true;
    }

    private String label(String en, String tw, String cn, String ja, String ko) {
        Locale locale = Locale.getDefault();
        switch (locale.getLanguage()) {
            case "zh": return "CN".equals(locale.getCountry()) || "Hans".equals(locale.getScript()) ? cn : tw;
            case "ja": return ja;
            case "ko": return ko;
            default: return en;
        }
    }

    private void consent(PluginCall call, Runnable action) {
        if (dialogOpen) { call.resolve(); return; }
        dialogOpen = true;
        new AlertDialog.Builder(getActivity())
            .setTitle("Google Play Games")
            .setMessage(label("Sign in and share your score with Google Play Games? Cloud backup is optional.",
                "要登入 Google Play Games 並分享分數嗎？你可以自行選擇是否備份進度。",
                "要登录 Google Play Games 并分享分数吗？你可以自行选择是否备份进度。",
                "Google Play Games にログインしてスコアを共有しますか？クラウド保存は任意です。",
                "Google Play Games에 로그인하여 점수를 공유하시겠어요? 클라우드 저장은 선택 사항입니다."))
            .setNegativeButton(android.R.string.cancel, (d,i) -> call.resolve())
            .setPositiveButton(android.R.string.ok, (d,i) -> action.run())
            .setOnCancelListener(d -> call.resolve())
            .setOnDismissListener(d -> dialogOpen = false).show();
    }

    // No birth information is persisted, logged, or sent to the SDK.
    private void ageScreen(PluginCall call, Runnable action) {
        if (dialogOpen || minor) { call.resolve(); return; }
        final EditText input = new EditText(getActivity());
        input.setInputType(InputType.TYPE_CLASS_NUMBER);
        input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(6)});
        input.setHint("YYYYMM");
        input.setSaveEnabled(false);
        if (android.os.Build.VERSION.SDK_INT >= 26)
            input.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
        final boolean[] adult = {false};
        dialogOpen = true;
        new AlertDialog.Builder(getActivity())
            .setTitle("Google Play Games")
            .setMessage(label("Enter your birth year and month (YYYYMM).",
                "請輸入出生年份和月份（西元年，共六碼）。","请输入出生年份和月份（共六位数字）。",
                "生年月を西暦で入力してください（6桁）。","출생 연도와 월을 입력하세요(6자리)."))
            .setView(input)
            .setNegativeButton(android.R.string.cancel, (d,i) -> call.resolve())
            .setPositiveButton(android.R.string.ok, (d,i) -> {
                String text = input.getText().toString();
                if (!text.matches("[0-9]{6}")) { call.resolve(); return; }
                int year = Integer.parseInt(text.substring(0,4));
                int month = Integer.parseInt(text.substring(4));
                Calendar now = Calendar.getInstance();
                int ageMonths = (now.get(Calendar.YEAR) - year)*12 + now.get(Calendar.MONTH)+1 - month;
                if (month < 1 || month > 12 || ageMonths < 0 || ageMonths > 120 * 12) {
                    call.resolve(); return;
                }
                // The exact day is intentionally unknown. Defer until after the birthday month.
                if (ageMonths <= 18 * 12) { minor = true; call.resolve(); return; }
                adult[0] = true;
            })
            .setOnCancelListener(d -> call.resolve())
            .setOnDismissListener(d -> {
                dialogOpen = false;
                if (adult[0]) {
                    if (!getActivity().isFinishing() && !getActivity().isDestroyed()) consent(call, action);
                    else call.resolve();
                }
            }).show();
    }

    private boolean family() {
        return false;
    }

    private PlayHost startHost() {
        if (host == null) {
            PlayHost candidate = new PlayHost(getActivity());
            candidate.start();
            host = candidate;
        }
        return host;
    }

    @PluginMethod
    public void report(PluginCall call) {
        Integer score = call.getInt("score");
        if (score == null || score < 0 || family() || mixed()) {
            call.reject("Unavailable");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                PlayHost active = startHost();
                if (score > 0) active.report(score.longValue());
                call.resolve();
            } catch (RuntimeException e) {
                call.reject("Unavailable");
            }
        });
    }

    @PluginMethod
    public void menu(PluginCall call) {
        String save = call.getString("save");
        String request = call.getString("request");
        Integer score = call.getInt("score");
        if (save == null || save.length() > 2000000 || request == null ||
                score == null || score < 0 ||
                (family() && !Boolean.TRUE.equals(call.getBoolean("grownup")))) {
            call.reject("Invalid input");
            return;
        }
        Runnable open = () -> {
            try {
                PlayHost active = startHost();
                if (score > 0) active.report(score.longValue());
                active.menu(save, raw -> {
                    JSObject payload = new JSObject();
                    payload.put("request", request);
                    payload.put("save", raw);
                    notifyListeners("restore", payload);
                });
                call.resolve();
            } catch (RuntimeException e) {
                call.reject("Unavailable");
            }
        };
        getActivity().runOnUiThread(() -> {
            if (family()) consent(call, open);
            else if (mixed() && host == null) ageScreen(call, open);
            else open.run();
        });
    }
}
