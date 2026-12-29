package tw.mars.pgs;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.widget.Toast;
import com.google.android.gms.games.*;
import com.google.android.gms.games.snapshot.*;
import com.google.android.gms.tasks.Task;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.function.Consumer;

/** One host per Activity. All SDK work starts after the game grants access. */
public final class PlayHost {
    private final Activity a;
    private boolean started, busy;
    private String owner;
    private long best, sent;
    private static final String SLOT = "mars-progress-v1";
    private static final int MAX = 3_000_000;
    public PlayHost(Activity activity) { a = activity; }
    private boolean alive() { return !a.isFinishing() && !a.isDestroyed(); }
    private String tr(String zh, String en) {
        return "zh".equals(Locale.getDefault().getLanguage()) ? zh : en;
    }
    private void say(String s) {
        if (alive()) Toast.makeText(a,s,Toast.LENGTH_LONG).show();
    }
    private void failed() {
        busy = false;
        say(tr("無法完成操作，本機進度不變。","Could not complete the action. Local progress is unchanged."));
    }
    private <T> void run(Task<T> task, Consumer<T> then) {
        task.addOnCompleteListener(t -> {
            if (!alive()) return;
            if (!t.isSuccessful()) { failed(); return; }
            try { then.accept(t.getResult()); } catch (RuntimeException e) { failed(); }
        });
    }
    public void start() {
        a.runOnUiThread(() -> {
            if (!GameConfig.LIVE || started || !alive() || !GameConfig.PACKAGE.equals(a.getPackageName())) return;
            try {
                PlayGamesSdk.initialize(a);
                started = true;
                PlayGames.getGamesSignInClient(a).isAuthenticated().addOnSuccessListener(a, r -> {
                    if (r.isAuthenticated()) PlayGames.getPlayersClient(a).getCurrentPlayer()
                        .addOnSuccessListener(a, p -> bind(p.getPlayerId()));
                });
            } catch (RuntimeException unavailable) { started = false; }
        });
    }
    private boolean bind(String id) {
        if (id == null || id.isEmpty()) return false;
        if (owner != null && !owner.equals(id)) {
            say(tr("帳號已變更，請重新開啟遊戲。","Account changed. Please restart the game."));
            return false;
        }
        owner = id;
        if (best > sent) {
            PlayGames.getLeaderboardsClient(a).submitScore(GameConfig.BOARD,best);
            for(int i=0;i<GameConfig.AWARDS.length;i++)
                if (best >= GameConfig.LEVELS[i])
                    PlayGames.getAchievementsClient(a).unlock(GameConfig.AWARDS[i]);
            sent = best;
        }
        return true;
    }
    public void report(long score) {
        a.runOnUiThread(() -> {
            if (!started || !alive() || score <= sent) return;
            best = Math.max(best,score);
            if (owner != null) PlayGames.getPlayersClient(a).getCurrentPlayer()
                .addOnSuccessListener(a, p -> bind(p.getPlayerId()));
        });
    }
    public void menu(String saveJson, Consumer<String> restore) {
        a.runOnUiThread(() -> {
            if (!alive() || busy) return;
            start();
            if (!started) { say(tr("此版本尚未連結 Play Games。","Play Games is unavailable in this build.")); return; }
            GamesSignInClient auth = PlayGames.getGamesSignInClient(a);
            run(auth.isAuthenticated(), s -> {
                if (s.isAuthenticated()) choose(saveJson,restore);
                else run(auth.signIn(), r -> {
                    if (r.isAuthenticated()) choose(saveJson,restore);
                    else failed();
                });
            });
        });
    }
    private void choose(String save,Consumer<String> restore) {
        run(PlayGames.getPlayersClient(a).getCurrentPlayer(), player -> {
            if (!bind(player.getPlayerId())) return;
            String[] items = {tr("成就","Achievements"),tr("排行榜","Leaderboard"),
                tr("備份到雲端","Back up to cloud"),tr("從雲端還原","Restore from cloud")};
            new AlertDialog.Builder(a).setTitle("Play Games · "+player.getDisplayName())
                .setItems(items,(dialog,i)->{
                    if (i==0) show(PlayGames.getAchievementsClient(a).getAchievementsIntent());
                    else if (i==1) show(PlayGames.getLeaderboardsClient(a).getLeaderboardIntent(GameConfig.BOARD));
                    else if (i==2 && (save==null || save.isEmpty()))
                        say(tr("目前沒有可備份的進度。","No progress available to back up."));
                    else confirm(i==2 ?
                        tr("要用本機進度覆蓋這個帳號的雲端存檔嗎？","Replace this account’s cloud save with local progress?") :
                        tr("要用雲端存檔取代本機進度嗎？","Replace local progress with the cloud save?"),
                        ()->sync(i==2,save,restore));
                }).setNegativeButton(android.R.string.cancel,null).show();
        });
    }
    private void show(Task<Intent> intent) { run(intent,i->a.startActivityForResult(i,4705)); }
    private void confirm(String question,Runnable action) {
        new AlertDialog.Builder(a).setMessage(question).setNegativeButton(android.R.string.cancel,null)
            .setPositiveButton(android.R.string.ok,(d,w)->action.run()).show();
    }
    private void sync(boolean write,String save,Consumer<String> restore) {
        if (busy) return;
        busy = true;
        run(PlayGames.getPlayersClient(a).getCurrentPlayer(), player -> {
            if (!owner.equals(player.getPlayerId())) { failed(); return; }
            SnapshotsClient client = PlayGames.getSnapshotsClient(a);
            run(client.open(SLOT,write,SnapshotsClient.RESOLUTION_POLICY_MANUAL),result->{
                if (result.isConflict()) {
                    SnapshotsClient.SnapshotConflict c = result.getConflict();
                    client.discardAndClose(c.getSnapshot());
                    client.discardAndClose(c.getConflictingSnapshot());
                    busy=false;
                    say(tr("雲端有兩份不同進度，已保留兩份存檔。","Conflicting cloud saves. Both versions have been kept."));
                    return;
                }
                Snapshot snap = result.getData();
                if (snap==null) { failed(); return; }
                try {
                    SnapshotContents data = snap.getSnapshotContents();
                    if (write) {
                        byte[] bytes = new JSONObject().put("schema",1).put("game",a.getPackageName())
                            .put("owner",owner).put("save",save).toString().getBytes(StandardCharsets.UTF_8);
                        if (bytes.length > MAX || !data.writeBytes(bytes)) throw new IllegalStateException();
                        run(client.commitAndClose(snap,new SnapshotMetadataChange.Builder()
                            .setDescription("Game progress").build()),meta->{
                                busy=false; say(tr("進度已備份。","Progress backed up."));
                            });
                    } else {
                        byte[] bytes = data.readFully();
                        if (bytes.length > MAX) throw new IllegalArgumentException();
                        JSONObject json = new JSONObject(new String(bytes,StandardCharsets.UTF_8));
                        if (json.getInt("schema")!=1 || !a.getPackageName().equals(json.getString("game"))
                            || !owner.equals(json.getString("owner")) || json.getString("save").isEmpty())
                            throw new IllegalArgumentException();
                        client.discardAndClose(snap);
                        busy=false;
                        restore.accept(json.getString("save"));
                    }
                } catch(Exception invalid) {
                    if (!snap.getSnapshotContents().isClosed()) client.discardAndClose(snap);
                    failed();
                }
            });
        });
    }
}
