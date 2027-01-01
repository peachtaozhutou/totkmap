# 王国地图 Mac 版

在 macOS 14 或更高版本安装 Xcode Command Line Tools（终端执行 `xcode-select --install`），需要 Swift、Python 3.9+ 和系统 WebKit。无需 pip、游戏文件或开发者账号。已在 Apple Silicon 测试。

解压完整仓库，在仓库根目录运行以下命令。也可以双击「构建王国地图.command」。

```sh
bash 构建王国地图.command
open 王国地图.app
```

脚本从 app/ 复制地图，生成图标和四龙轨道数据，编译 Swift，进行本机签名并校验。重复构建时上一版保存在 macos/out/previous。联动需要保留仓库目录结构，将生成的 App 留在仓库根目录。数据基于 yalincc/totkmap V3.2.4。魔像和电池制造机的存档标记直接使用上游共享映射表。

## 室内地图与备份管理

开启「跟随」和「自动切层」后，主地图、小地图和配对手机都会在进入风、火、水、雷四大神殿或浮空海拉鲁城堡时自动对准当前位置。缩放不足时自动放大，离开后恢复原缩放。手动调整的缩放优先。小地图底部显示地点和楼层，导航时同时显示距离。城堡按三维区域判断，楼层重叠时保持当前楼层以避免来回切换。

每个构建目录保留上一版地图在 `out/previous`。成功更新后会清理旧构建脚本生成且通过签名校验的历史地图备份。写回成功后，每个游戏版本和存档用户跨槽位保留最近 3 份自动备份。手动另存的文件不参与轮换。

## Mac 存档修改器

保存并退出游戏，选好版本，在「地图」菜单打开「存档修改器…」。启用存档同步后会自动读取最新槽位。修改并预览后，点「写回游戏存档」，在 Mac 弹窗中核对版本和槽位，选择「备份并写回」。继续编辑前请重新读取。常规地图同步只读，手机和手动导入的文件不能直接写回。

仅替换当前 MNG 版本下读取时的 `profile/save/<用户>/<槽位>/progress.sav`。存档在编辑期间发生改变、切换版本、关闭同步或检测到游戏运行时会拒绝写回。原件保存在 `~/Library/Application Support/TOTKMapMac/SaveBackups/<版本>/<用户>/<槽位>/<时间和编号>/progress.sav`，版本 1、2、3 依次对应 Switch 1、Switch 2 和第二探索。需要恢复时先退出游戏，保留当前文件，再将备份复制回对应版本和槽位。

## 游戏联动（可选）

1. 用 MNG 在本机生成 1.4.3 游戏 App，保留构建源码缓存及 opus、libvpx 依赖。若是自编译版本，可把可信、与游戏构建号匹配的 MNG Git 工作树放在仓库根目录下的 MacNativeGames/。构建会运行该工作树的 Makefile。第二探索还支持仓库根目录的 `quest-src/` Git 工作树，入口重建前会核对游戏构建号。仓库不提供游戏、模组、存档或 MNG 环境。
2. 保存并退出游戏。地图中按 ⌘O 选择 Switch 1、Switch 2 或第二探索的游戏 App，按 ⌘G 联动启动。匹配时复用入口，构建号改变时尝试重建，缺少匹配源码或接口不兼容时提示原因。普通启动不发送定位。
3. 进入游戏后按 ⌘F 跟随，⌥⌘M 显示小地图。四龙实时数据过期后恢复静态轨迹。第二探索使用独立存档和地图标记，底图仍是原版。
4. 存档同步默认关闭，开启后按最近存档刷新完成标记，可能覆盖手动进度。手机镜像仅在可信局域网使用，配对链接通过明文 HTTP 提供位置和导航控制。切换到第二探索后需重新配对。

第二探索 1.15 沿用原版底图，仅在专用配置下加载模组点位。19 只古栗欧克中有 18 只可以同步，地表 D-5 高空的雷电古栗欧克（-1976, -807, 795）需手动标记。2 处新增瘴气魔在地底「瘴气魔-固定」中。1,341 个宝箱按实际奖励关联装备、布料、贤者的遗志和设计图。火之贤者布料箱 Gc-882 也参考永久获取记录。地表「残旧的地图」显示获取位置，地底「地图藏宝」显示对应奖励。

- 按装备名可查 16 件宝箱装备、幻影阔剑、萨格诺的 12 件一星兑换品和断裂的巨人之剑。商店的材料按钮可定位到地底原件。圣弓只标有条件的回购点，首次取得途径待确认。
- 679 名地底残影士兵按实际区域和单手、双手、长枪类型显示随机候选。「变更怪物」「怪物配装」「散落装备」「装备变化」「依盖队掉落」「装置与建材」「材料与物品」可以按需开启。掉落和刷新条件依据配置，实机结果可能因等级或事件变化。
- 神庙内部物品显示在入口详情，不使用室内坐标创建大世界点位。告示牌、部分任务奖励和防具强化材料按第二探索配置更新。

开启「存档同步」后，后台服务每 0.4 秒检查所选版本的最新槽位。文件写入满 1 秒且读取期间未变化时，服务调用随 App 构建的 SaveSummary，通过 macOS 自带的 JavaScriptCore 运行地图的存档解析器。解析后再次核对槽位和版本，校验通过才发布。无需安装 Node.js 即可使用。

主地图、小地图和已配对手机直接读取同一份进度。游戏全屏、地图最小化或切到其他桌面时，保持地图 App 运行，手机页面放在前台即可。游戏实际保存后才有新进度，首次加载、网络和设备休眠可能增加等待时间。关闭同步后停止检测，关闭手机镜像后配对链接失效。手机只能获取进度摘要，无法取得原始存档或写回凭据。

开启存档同步时，手机也能看到已发现地名和区域探索度。配对期间可同步显示分类与设置。原版和第二探索的 11 个制炼魔像按当前存档自动标记。初始空岛看是否对话，地底 10 处废矿看是否激活。监视堡垒和初始空岛的电池制造机按访问记录自动标记。原版和第二探索中，25 个管家魔像按各自的对话记录自动标记，包括电池制造机旁的两个。复苏神庙旁的 1 个和初始空岛共用对话记录的 3 个仍需手动标记。木匠、采矿、猎人、料理、管理和锻造魔像共 17 个，也按各自的对话记录自动标记。米涅鲁仍需手动标记。游戏保存后地图会刷新，配对手机同步显示。

手机扫码后，「声之记忆」的已听状态和 58 个普通魔像点位的手动完成标记会双向同步，无需开启存档同步。任一端取消标记或重置声之记忆也会同步。首次合并只读取当前方案的手动魔像标记，不会把仅由存档完成的点位转为手动完成。35 个方块魔像沿用存档同步，开启后由 Mac 向手机发送击败进度。方块魔像和其他点位的手动标记不参与双向同步。请保持 Mac 地图运行。

Switch 1 和 Switch 2 原版共用进度，第二探索独立保存。两套记录分别保存在 Mac 的 `~/Library/Application Support/TOTKMapMac/shared-marks-original.json` 和 `shared-marks-quest.json`。首次连接会补入当前页面可读取且 Mac 尚未记录的旧标记。取消后重新连接不会因旧标记恢复已完成。旧版手机记录没有版本信息，只能归入首次连接的版本。地址或端口改变后浏览器可能无法读取以前的本地记录。

手机镜像页面在前台时，导航和「声之记忆」自动播报交给手机，Mac 小地图保持静音。关闭手机页面、切到后台或断线约 3 秒后，Mac 主地图恢复自动播报。停止共享会立即取消手机接管。

### 第二探索蓝图

联动入口会继承第二探索 App 的 `MNGBuildPython` 和 `MNGSourceRepo`，路径改变后再次联动会刷新入口。第二探索的蓝图和存档位于 `TOTK2/SecondQuest/blueprints` 和 `TOTK2/SecondQuest/profile`，原版仍使用 `TOTK2/blueprints` 和 `TOTK2/profile`。这些目录均在 `~/Library/Application Support/MacNativeGames/` 下。

若 MNG 尚未识别第二探索的应用标识，独立版和联动版还需要 [MNG 蓝图工具补丁](second-quest-blueprints.patch)。地图构建不会自动改写外部 MNG 源码。此补丁针对 MNG 70aa537d 和基于它的第二探索构建 6675c8ba，包含建造历史读取、游戏内导入方案和目录隔离测试。

退出游戏后，在地图仓库根目录运行以下命令，将第一行改为自己的第二探索 App 路径。已经应用补丁的环境无需重复操作。若检查失败，请核对源码版本，勿强制覆盖。

```bash
app="/path/to/王国之泪_第二探索.app"
repo=$(plutil -extract MNGSourceRepo raw "$app/Contents/Info.plist")
py=$(plutil -extract MNGBuildPython raw "$app/Contents/Info.plist")
patch="$PWD/macos/second-quest-blueprints.patch"
git -C "$repo" apply --check "$patch" &&
  git -C "$repo" apply "$patch" &&
  (cd "$repo" && "$py" -B -m unittest tests.test_totk_blueprint tests.test_totk_blueprint_live)
```

测试通过后重新启动游戏。若更换了 MNG 源码目录，请确认新目录也已支持第二探索。

## 构建后测试

在 macos 目录执行，下面的测试不需要真实游戏或存档。

```sh
python3 Tests/backups.py
python3 Tests/bridge_manager_test.py
python3 Tests/quest_profiles.py
python3 Tests/audio_route.py
python3 Tests/check.py
swiftc Tests/Web.swift -o out/webtest
python3 Tests/quest_markers.py
python3 Tests/dungeons.py
python3 Tests/shared_marks.py
python3 Tests/dragons.py
```

构建后可用 `node Tests/forge_constructs.js` 逐点检查电池制造机和全部普通魔像。可在命令末尾追加本地 progress.sav 路径进行只读验证。`python3 Tests/paired.py 3` 可使用第二探索存档验证手机同步，参数 1、2 对应两个原版。

安装 Node.js 后，可用 `node Tests/audio_route.js` 验证主地图、小地图和手机的播报切换。

真实存档解析可用 python3 Tests/check.py --save（需要 Node.js）。Tests/editions.py 依赖本机三款游戏和第二探索联动入口。

安装 Node.js 并编译上面的 WebKit 测试程序后，运行 `python3 Tests/writeback.py --webkit`。测试需要三个版本各一份本地存档，仅在临时副本中模拟确认和写回。

在 macos 目录下运行 `python3 -B Tests/quest_save.py` 可在内存副本中验证古栗欧克、布料记录和原版隔离，需要本机第二探索存档。

在 macos 目录下运行 `python3 -B Tests/background_sync.py --webkit`，用上述 WebKit 测试程序验证仅手机页面在线时的更新延迟、半写入文件和版本切换。需要三个版本的本地存档，测试进程仅使用临时副本和回环端口。
