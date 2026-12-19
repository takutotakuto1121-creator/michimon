# Azure AI Foundry の設定

新しい写真の判定に使います。OpenAI のキーとは別の設定です。

1. Foundry のプロジェクトに、画像を入力できるモデルを配置する(発表では GPT-4.1 mini)。
2. `az login` でサインインする。
3. 環境変数を設定して、判定用のエージェントを作り、起動する。

```sh
export FOUNDRY_PROJECT_ENDPOINT="https://<resource>.services.ai.azure.com/api/projects/<project>"
export FOUNDRY_MODEL_DEPLOYMENT="<モデルの配置名>"
export MICHIMON_AZURE_SUBSCRIPTION="<サブスクリプションID>"
cd app
npm run agent:create                  # 写真の判定用
node create-agent.mjs --operator      # 事業者画面の「AIで根拠を確認」用
MICHIMON_MODE=foundry npm start
```

| 環境変数 | 役割 |
|---|---|
| `MICHIMON_COMPACT=1` | 送る写真を長辺224pxに縮め、参照する基準を標識と路面に絞る |
| `MICHIMON_FACE_QUALITY=medium` | 顔の絵を、速さより画質を優先して描く |
| `MICHIMON_MAP_MODE=azure` と `AZURE_MAPS_SUBSCRIPTION_KEY` | 地図の背景を Azure Maps にする |
| `AZURE_SPEECH_REGION` と `AZURE_SPEECH_KEY` | OpenAI のキーが無いとき、Azure Speech で読み上げる |
