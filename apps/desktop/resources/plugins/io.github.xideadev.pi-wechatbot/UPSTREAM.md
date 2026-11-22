# 上游来源

- 项目：PI_WeChatBot（Xidea，www.ifolo.cn）
- 仓库：https://github.com/XideaDev/Pi-WechatBot
- 版本：1.4.0（manifest 里的版本号保持上游原样）
- 许可：MIT（见 LICENSE，随包保留版权声明）

## NexCut 的改动

NexCut 把这个插件作为内置插件随应用发布。安装后的 1.4.0 在 NexCut 里有四个问题，已在本地修好，改动如下：

| 文件 | 改动 |
|---|---|
| `lib/app-paths.js`（新增）、`lib/remote-commands.js`、`main.js` | 会话和数据库目录按宿主实际用的数据目录找（如开发版的 `~/.pi-desktop-dev`），不再写死 `~/.pi-desktop`；以前在开发版里会话列表、回复推送都读不到 |
| `lib/session-watcher.js` | 只转发文字内容块，过滤思考块、工具调用块（以前会把模型的思考过程发到微信） |
| `lib/wechat-client.js`、`lib/media-downloader.js` | 支持接收视频消息：识别视频类型（type 5），兼容“十六进制再 base64”的 AES 密钥，下载超时调长 |
| `main.js` | 收到视频后下载到本地，把文件路径写进给智能体的提示里（可以直接让它剪这条视频） |

用户在插件市场装了上游更新时，以用户装的为准（内置插件不能卸载，可以禁用）。

## 文件校验（SHA-256）

| 文件 | SHA-256 |
|---|---|
| `LICENSE` | `97967939a83f14519eddddab383bba672b0e2ec74a52c1450fa8f7bcf1d333ad` |
| `README.md` | `f49cc5605b7a8a633e091cbfe53e02c796305ae5cde01b77397b87f48a525c21` |
| `docs/assets/preview-about.png` | `dfbfabb8c34e15e0227dffc12e04926c142abcb6a6f95534d78959969a70ac58` |
| `docs/assets/preview-commands.png` | `fa648bec002c0bf91b7ae667b7b9dfa83d4e15a64bd19a1c777b65e7c422befc` |
| `docs/assets/preview-overview.png` | `e9db51fcf084c33b2bc565ffe52dc1476020bc76315c41bf1e9d3c28fcac9544` |
| `docs/assets/preview-sessions.png` | `06a7174faf1d1af3a758f46036ac872559b1fd689985929b61362da777ecc762` |
| `extensions/agent.js` | `98e49c97aa19c0d32d61cf2abe50c9d68082a74009cdf4a75ae6ba11ef63b470` |
| `lib/app-paths.js` | `bd7404a802ba83dab040e39339be92de9ccf0f83ff5bb435cfe483827e5aee3c` |
| `lib/constants.js` | `3b9c0c3e9c6fed9c1fc0083f25804a642468d02f27d6623eb53d01400599f0e4` |
| `lib/markdown.js` | `dc0dc2f8e3d90c2b0ad87580640dbaac65c7c6b0672a476004d77409468ee5e7` |
| `lib/media-downloader.js` | `c5dad2d30ac0949aae1e19777766b2c274ce8b77c440128e0ab70b377d94954a` |
| `lib/media-uploader.js` | `5d044c15aa866af1b65ce60441f023543653c96d969e3ba6a6ffb7bd6bb063db` |
| `lib/qrcode/QR8bitByte.js` | `a67f0b2239db81b1fc1dfd8e169a879d7075dd79d0ae00dc155e9c3bac595891` |
| `lib/qrcode/QRBitBuffer.js` | `0b5de11b341f5dd92caf3e3a26469f86fa3eb9b3795db6a489e4d53d91ecb67d` |
| `lib/qrcode/QRErrorCorrectLevel.js` | `d11a145632cea07057084190e86243b3054f30fc77256dc5ea0dc0e0cae54608` |
| `lib/qrcode/QRMaskPattern.js` | `b1f5a99876a31fccbfba89b973e11a4eb295f47b4b00e923814215309c0a725e` |
| `lib/qrcode/QRMath.js` | `481fe65cd1a049a3cdd659ff20c45eb4e0cb2db285fa63a42478727e1b051667` |
| `lib/qrcode/QRMode.js` | `6b8ec04257a2d23b01e8189815292dca3651b38ea0a8f9c975b3c1d18dfb1b01` |
| `lib/qrcode/QRPolynomial.js` | `76eb786a451ceee003cb4279b7bc559e8a77321dad19ce11825a4d98d470b422` |
| `lib/qrcode/QRRSBlock.js` | `78281d6a39b575a1078f1f70e7311e4a3c8b67e15e5468c25521b64d6ff6b931` |
| `lib/qrcode/QRUtil.js` | `4191ce852ba66124c4f1fc3bb1a507f667193c0466731339d8c1e66a19aa6bc5` |
| `lib/qrcode/index.js` | `7377be90fc61a40268acf7f30d5bd89c2fca99c57ef5391623de8c151b8da7df` |
| `lib/qrcode-svg.js` | `197e314b4e022ee2d6dc3b2140ba754e67fa0f4aa71fa6547df933e365bfba80` |
| `lib/remote-commands.js` | `4e4f3cff5c91a6a7dfc16b2930aa9a07fa837a975511922044f1bb595ef2078b` |
| `lib/session-watcher.js` | `0b9843366742337dcd654bd41d7cb918ff595e11dcf76f2c7280de946588837f` |
| `lib/state-storage.js` | `4f606dfa36e76a30fa42aea665b259b176b400694142fbe6c444db735d864b59` |
| `lib/wechat-api.js` | `209fe23bff472dd01f3e77fef69c276cfbda5aa27bb1eb240ceb1b8e848769fb` |
| `lib/wechat-client.js` | `b24d8ee5d1288391a56698be972199229687af53ba1bc570fb1519f90512a016` |
| `main.js` | `4746f4cdaf7986a6442827bda6351ed46b8555b166cd899bbc5b5ee303bcac84` |
| `manifest.json` | `a663e1c2708db6f611305bd81a99d3781ee25d3ab7dee241b1556dcd88e2f2d0` |
| `package.json` | `4d9a9b14fae9d2f070a8373ccbc7fc2b864875d0a75c4127f125258be3d72c54` |
| `renderer/index.html` | `89a5ab8d248ef1815a481dbf7cf94b53b58feed76723e33dd79b80c06564362e` |
