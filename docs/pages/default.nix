{ pkgs, source, cli, wasm, guide, terminal, elmChecks, zigDeps, revision, count }:
let
  ghostty = pkgs.fetchurl {
    url = "https://registry.npmjs.org/ghostty-web/-/ghostty-web-0.4.0.tgz";
    hash = "sha256-kL9HO2x/Q6teUu6Y2CleBPscawe5KOl5VInfHoy4gC4=";
  };
in
pkgs.runCommand "docscan-pages" {
  nativeBuildInputs = [ pkgs.nodejs pkgs.pandoc pkgs.librsvg ];
  FONTCONFIG_FILE = pkgs.makeFontsConf { fontDirectories = [ pkgs.dejavu_fonts ]; };
  inherit revision count;
} ''
  export HOME=$TMPDIR
  test -e ${elmChecks}
  cp ${guide}/elm.min.js ${guide}/elm-LICENSE .
  cp ${terminal.adapter} ghostty.mjs
  mkdir -p "$out" docs tests/wasm
  cp ${source}/README.md ${source}/LICENSE .
  cp --no-preserve=mode -r ${source}/docs/pages docs/
  cp ${source}/tests/wasm/readme.mjs tests/wasm/
  tar -xzf ${ghostty} package/LICENSE package/dist/ghostty-web.umd.cjs
  tar -xzf ${zigDeps}/p/chardetz-*.tar.gz --strip-components=1 --wildcards "*/COPYING" "*/THIRD_PARTY_LICENSES"
  node tests/wasm/readme.mjs ${cli}/bin/docscan ${wasm}/docscan.wasm
  node docs/pages/generate.mjs ${wasm}/docscan.wasm "$out" "$revision" "$count" ${cli}/bin/docscan
  rsvg-convert -w 32 docs/pages/icon.svg > "$out/icon.png"
  rsvg-convert -w 180 docs/pages/icon.svg > "$out/touch.png"
  rsvg-convert docs/pages/preview.svg > "$out/preview.png"
  touch "$out/.nojekyll"
''
