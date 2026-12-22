# Guichet 1

## Français

**Construis la pire administration du monde.** Un guichet, une file, un tampon. Embauche des agents, ajoute des formulaires, et découvre ce que tu fabriques vraiment : du temps perdu. Jeu incrémental gratuit, sans publicité, sans compte, sans collecte de données. La progression est sauvegardée sur cet appareil.

[Jouer en ligne](https://vlebourl.github.io/guichet-1/) · [Télécharger une version](https://github.com/vlebourl/guichet-1/releases)

- **iPhone** · ouvre le jeu dans Safari, puis choisis **Partager**, **Sur l’écran d’accueil** et **Ajouter**.
- **Android** · installe le jeu depuis le menu du navigateur ou ouvre l’APK universel. Android peut demander d’autoriser l’installation depuis la source du téléchargement. Un APK `-debug.apk` est signé avec une clé de débogage. Une mise à jour signée avec une autre clé exige une désinstallation, qui efface la sauvegarde locale.
- **macOS** · ouvre le DMG universel Intel et Apple Silicon, puis glisse le jeu dans Applications. La signature est ad hoc et l’app n’est pas notariée. Si Gatekeeper bloque l’ouverture, vérifie la provenance et le fichier `SHA256SUMS.txt` avant d’utiliser **Réglages Système → Confidentialité et sécurité → Ouvrir quand même**, si l’option est disponible.
- **Windows x64** · ouvre l’installeur `.exe`. Windows peut afficher un avertissement SmartScreen, car l’installeur est non signé. Vérifie la provenance et le fichier `SHA256SUMS.txt` avant de poursuivre.
- **Autres ordinateurs** · utilise l’option d’installation de ton navigateur, si elle est disponible. La version web fonctionne hors ligne une fois les fichiers mis en cache. Ferme toutes les fenêtres du jeu pour appliquer une mise à jour web déjà téléchargée.

## English

**Build the worst office in the world.** One counter, one queue, one rubber stamp. Hire clerks, add paperwork, and find out what you are really producing: wasted time. A free incremental game with no ads, no account and no data collection. Progress is saved on this device.

[Play online](https://vlebourl.github.io/guichet-1/) · [Download a release](https://github.com/vlebourl/guichet-1/releases)

- **iPhone** · open the game in Safari, then choose **Share**, **Add to Home Screen**, and **Add**.
- **Android** · install from the browser menu or open the universal APK. Android may ask you to allow installs from the download source. A `-debug.apk` uses a debug signing key. Upgrading to an APK with a different signing key requires uninstalling first, which erases the local save.
- **macOS** · open the universal DMG for Intel and Apple Silicon and drag the game to Applications. The app is ad hoc signed and unnotarized. If Gatekeeper blocks it, verify the download source and `SHA256SUMS.txt` before using **System Settings → Privacy & Security → Open Anyway**, if available.
- **Windows x64** · run the `.exe` installer. Windows may show a SmartScreen warning because the installer is unsigned. Verify the download source and `SHA256SUMS.txt` before continuing.
- **Other desktops** · use your browser’s install option if available. The web version works offline after its files are cached. Close all game windows to apply a downloaded web update.

## Développement / Development

Node.js 22 · `npm ci` · `npm run dev` · `npm run typecheck` · `npm test` · `npm run build`

Démo audio / Audio demo · `/src/audio/demo.html` (Vite)

[Tauri 2 et prérequis / Tauri 2 and prerequisites](https://v2.tauri.app/start/prerequisites/) · `npx tauri dev` · Android `npx tauri android init`, `python3 src-tauri/prepare-android.py`, `npx tauri android build --apk`

[Licence MIT / MIT license](LICENSE)
