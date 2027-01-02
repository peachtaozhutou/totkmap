// Single read-only job. No web view, network, or access to the game's save path.
import Foundation
import JavaScriptCore

func summarize() throws {
    let input = FileHandle.standardInput.readDataToEndOfFile()
    guard (1048576..<16777216).contains(input.count), let js = JSContext() else { exit(2) }
    let map = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent()
        .deletingLastPathComponent().appendingPathComponent("Resources/Map")
    js.exceptionHandler = { _, error in
        fputs("SaveSummary: \(error?.toString() ?? "script error")\n", stderr)
        exit(3)
    }
    js.evaluateScript("var window = this; window.mapStorageKey = key => key;")
    var files = [
        "vendor/murmurhash3js.min.js", "data/totk_save_hashes.js", "data/locations_index.js",
        "data/world_xp_data.js", "data/explore_save_map.js", "data/construct_save_map.js",
        "data/chests_official.js", "data/markers.js", "data/armors.js", "data/armor-upgrade.js",
        "data/task-save.js", "data/dungeons.js"
    ]
    if CommandLine.arguments.contains("--quest") {
        js.evaluateScript("window.mapScope = 'quest';")
        files += ["data/catalogs.js", "quest-data.js", "quest-markers.js",
                  "quest-guide-data.js", "quest-guide.js", "quest-forts.js"]
    }
    for file in files + ["js/save-parser.js", "js/dungeon-layer.js"] {
        let url = map.appendingPathComponent(file)
        js.evaluateScript(try String(contentsOf: url, encoding: .utf8), withSourceURL: url)
    }
    guard let buffer = js.evaluateScript("var raw = new ArrayBuffer(\(input.count)); raw"),
          let pointer = JSObjectGetArrayBufferBytesPtr(js.jsGlobalContextRef, buffer.jsValueRef, nil)
    else { exit(4) }
    input.copyBytes(to: pointer.assumingMemoryBound(to: UInt8.self), count: input.count)
    // Share the same parser and data tables as manual imports. Only return derived fields.
    guard let result = js.evaluateScript("""
        (() => {
          const api = TOTKSaveParser, p = api.parse(raw);
          if (!p.ok) throw Error(p.error);
          return JSON.stringify({
            counts: api.collect(p),
            doneIds: Object.keys(api.matchExploreDone(p, TOTK_EXPLORE_SAVE_MAP, TOTK_CHESTS_OFFICIAL)),
            forts: p.forts,
            questDone: api.questDone(p, TOTK_TASK_SAVE),
            visitedLocations: api.collectLocationsVisited(p).visitedHashes,
            dungeonDone: TOTK_DUNGEON_LAYER.completionFromSave(p),
            worldXP: api.calcWorldXP(p),
            version: p.version
          });
        })()
        """)?.toString() else { exit(5) }
    FileHandle.standardOutput.write(Data(result.utf8))
}
do { try summarize() } catch { fputs("SaveSummary: \(error)\n", stderr); exit(1) }
