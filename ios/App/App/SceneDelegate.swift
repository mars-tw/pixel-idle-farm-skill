import UIKit
import WebKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = FarmBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

// Keep native launch art visible while WKWebView loads the local game.
// A non-empty system status bar is not proof of a ready WebView.
final class FarmBridgeViewController: CAPBridgeViewController {
    private let cover = UIView()
    private let activity = UIActivityIndicatorView(style: .medium)
    private let retry = UIButton(type: .system)
    private var generation = 0
    private var since = ProcessInfo.processInfo.systemUptime

    override func viewDidLoad() {
        super.viewDidLoad()
        cover.backgroundColor = UIColor(red: 0.99, green: 0.95, blue: 0.83, alpha: 1)
        let art = UIImageView(image: UIImage(named: "Splash"))
        art.contentMode = .scaleAspectFill
        art.clipsToBounds = true
        cover.frame = view.bounds
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        art.frame = cover.bounds
        art.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        cover.addSubview(art)
        let bar = UIStackView(arrangedSubviews: [activity, retry])
        bar.axis = .horizontal
        bar.alignment = .center
        bar.spacing = 9
        bar.backgroundColor = UIColor(white: 0.05, alpha: 0.86)
        bar.layer.cornerRadius = 17
        bar.isLayoutMarginsRelativeArrangement = true
        bar.layoutMargins = UIEdgeInsets(top: 2, left: 18, bottom: 2, right: 18)
        bar.translatesAutoresizingMaskIntoConstraints = false
        activity.color = .white
        retry.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        retry.titleLabel?.adjustsFontSizeToFitWidth = true
        retry.setTitleColor(.white, for: .normal)
        retry.setTitleColor(.white, for: .disabled)
        retry.addTarget(self, action: #selector(tryAgain), for: .touchUpInside)
        cover.addSubview(bar)
        view.addSubview(cover)
        NSLayoutConstraint.activate([
            bar.centerXAnchor.constraint(equalTo: cover.centerXAnchor),
            bar.widthAnchor.constraint(lessThanOrEqualTo: cover.safeAreaLayoutGuide.widthAnchor, constant: -18),
            bar.bottomAnchor.constraint(equalTo: cover.safeAreaLayoutGuide.bottomAnchor, constant: -15),
            retry.heightAnchor.constraint(greaterThanOrEqualToConstant: 48)
        ])
        beginWaiting()
    }

    @objc private func tryAgain() {
        guard retry.isEnabled, cover.superview != nil else { return }
        webView?.reload()
        beginWaiting()
    }

    private func beginWaiting() {
        generation += 1
        since = ProcessInfo.processInfo.systemUptime
        activity.startAnimating()
        retry.isEnabled = false
        retry.setTitle("正在開啟農場", for: .normal)
        let current = generation
        DispatchQueue.main.asyncAfter(deadline: .now() + 18) { [weak self] in
            guard let self, self.generation == current, self.cover.superview != nil else { return }
            self.activity.stopAnimating()
            self.retry.setTitle("開啟時間較長，點此重試", for: .normal)
            self.retry.isEnabled = true
        }
        probe(current)
    }

    private func probe(_ current: Int) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            guard let self, self.generation == current, self.cover.superview != nil else { return }
            guard let web = self.webView, !web.isLoading, UIApplication.shared.applicationState == .active else {
                self.probe(current)
                return
            }
            let test = """
            (() => {
              const map=document.getElementById('mapScene');
              return !!(document.readyState==='complete' && window.__farm?.state?.()
                 && map?.clientWidth>0 && map?.clientHeight>0 && document.getElementById('stoveLaunch')
                 && !document.getElementById('startupLoading'));
            })()
            """
            web.evaluateJavaScript(test) { [weak self] value, error in
                guard let self, self.generation == current, self.cover.superview != nil else { return }
                guard error == nil, value as? Bool == true else {
                    self.probe(current)
                    return
                }
                self.activity.stopAnimating()
                self.cover.removeFromSuperview()
                #if targetEnvironment(simulator)
                if let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first {
                    let ms = Int(1000 * (ProcessInfo.processInfo.systemUptime - self.since))
                    try? String(ms).write(to: folder.appendingPathComponent("FarmSceneReady.txt"), atomically: true, encoding: .utf8)
                }
                #endif
            }
        }
    }
}
