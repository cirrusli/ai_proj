# Cirrus Worlds

一个独立的本地 3D 场景浏览器。先在「月湾回廊」试走，再导入自己的 HY-World 资产。示例由 Three.js 几何体和着色器实时绘制，打开页面不调用模型。

## 第一次运行

需要 Node.js 22+（含 npm）、Python 3.10+（命令为 python）和支持 WebGL 2 的现代浏览器。Windows 可双击本目录的 `start.cmd`。首次安装需要联网。也可以在本目录运行以下命令。

```sh
npm ci
npm start
```

构建完成后自动打开 <http://127.0.0.1:4173/>。按 Ctrl+C 停止服务。再次使用可直接执行 `python serve.py`，代码变化后先执行 `npm run build`。只提供 dist 目录，静态依赖均打包在本地。换电脑时可仅复制 dist 和 serve.py，目标机需有 Python。

## 漫游

- 拖动画面环视，WASD 移动，Q 下降，E 上升，R 复位。窄屏或触屏显示左侧摇杆。
- 点击「导入场景」或把同一场景的文件一起拖入窗口。文件留在浏览器内存中，刷新后需要重新导入。
- 只选 scene.spz 即可自由飞行。一起选择 collision.ply 可开启相机球体与三角网格的碰撞检测，选择 position.json 可应用朝向、中心和尺度。
- 碰撞采用 Three.js Octree，当前不模拟重力或角色步行。位置文件按三元素数组和正比例因子解析。如果出生点或朝向不对，可先单独打开 SPZ 排查。大文件受显存和内存限制。

## 可选的腾讯云生成工具

Python 客户端只依赖标准库，和网页相互独立。下面这条命令只预演，不访问网络。

```sh
python world.py dusk --prompt "紫色晚霞中，石拱门沿着海面延伸到远山"
```

**真实提交会产生费用。** 先在腾讯云核对 TokenHub 世界模型开通情况、价格和抵扣条件。将 TOKENHUB_API_KEY 注入本机终端环境，禁止写入源码或浏览器。只有显式追加 `--submit` 才会提交一次生成请求。图片模式用 `--image-url` 替换 `--prompt`，输入腾讯云可访问的 HTTPS 图片地址，两者互斥。

生成目录为 worlds/dusk/。默认保存 scene.spz、position.json 和服务端提供的 collision.ply。添加 `--full` 可下载完整网格、点云与预览图。下载仅接受腾讯云 myqcloud.com 子域名的 HTTPS 链接，下载时不携带 API Key。

- 已有 task.txt 时，运行 `python world.py dusk --resume` 恢复查询与下载。每 5 秒查询一次，30 分钟后停止等待，已下载文件跳过。
- 如果提交请求超时且没有 task.txt，请先核对控制台任务和账单。脚本保留同名目录以防重复提交。确认任务 ID 后，可将 ID 单独写入该目录的 task.txt 再恢复。
- 确认需要重下某个文件时，先移走对应文件再恢复。请勿在公开仓库提交本地资产、签名链接和任务记录。

[HY-World 接口](https://cloud.tencent.com/document/product/1823/136578) · [模型计费](https://cloud.tencent.com/document/product/1823/130055) · [Spark](https://sparkjs.dev/docs/)

## 开发验证

`npm test` 运行模拟 API 的离线单元测试。`npm run build` 进行 TypeScript 检查和打包。浏览器回归测试可按以下步骤单独运行。

```sh
python -m pip install playwright pillow
python -m playwright install chromium
python tests/browser_smoke.py
```

测试会临时生成一个 SPZ v2 文件、一面三角形碰撞墙和位置数据，可通过 CHROMIUM_PATH 指定现有 Chromium。验证的是自制样本，真实 HY-World 返回值的坐标系、碰撞网格与大场景性能仍需用首个实际样本校准。
