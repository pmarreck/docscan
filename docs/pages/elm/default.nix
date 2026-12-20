# Offline, sandboxed production build of the guide with nixpkgs' Elm.
#
# elm-srcs.nix pins every package elm.json names. Regenerate it whenever
# elm.json changes (`elm2nix convert > elm-srcs.nix`). Evaluation fails if it is
# stale or if elm.json's "elm-version" differs from nixpkgs' compiler; see
# nix/elm-home.nix. checks.nix runs the formatter, tests and elm-review.
{ pkgs }:
let
  editor = import ./nix/editor.nix { inherit pkgs; };
  elm = pkgs.elmPackages.elm;
in
pkgs.stdenvNoCC.mkDerivation {
  pname = "docscan-guide";
  version = "0.1.0";
  src = pkgs.lib.fileset.toSource {
    root = ./.;
    fileset = pkgs.lib.fileset.unions [ ./elm.json ./src ];
  };
  postUnpack = ''
    cp ${editor.source} "$sourceRoot/src/LineEditor.elm"
  '';
  nativeBuildInputs = [ elm pkgs.uglify-js ];
  buildPhase = import ./nix/elm-home.nix {
    inherit pkgs elm;
    projects = [{ elmJson = ./elm.json; sources = import ./elm-srcs.nix; }];
  } + ''
    set -o pipefail
    export GHCRTS=-N2
    elm make src/Main.elm --optimize --output=elm.js
    uglifyjs elm.js --compress "pure_funcs=[F2,F3,F4,F5,F6,F7,F8,F9,A2,A3,A4,A5,A6,A7,A8,A9],pure_getters,keep_fargs=false,unsafe_comps,unsafe" \
      | uglifyjs --mangle --output elm.min.js
  '';
  installPhase = ''
    mkdir -p $out
    cp elm.min.js $out/
    cat ${editor.license} > "$out/elm-LICENSE"
    for package in browser core html json time url virtual-dom; do
      cat "$ELM_HOME"/${elm.version}/packages/elm/"$package"/*/LICENSE >> "$out/elm-LICENSE"
      echo >> "$out/elm-LICENSE"
    done
  '';
}
