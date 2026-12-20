# Pin the shared terminal, its browser checks and the accompanying MIT license.
{ pkgs }:
let
  base = revision: "https://raw.githubusercontent.com/pmarreck/xattr_stream/${revision}/web/shared/ghostty/v1";
  editor = base "e847b1792e4ebeab56bbdd3c4432c43632c28b23";
  renderer = base "2a8de03c5ae2be483050ce973470c8e43b057d2c";
  adapter = pkgs.fetchurl {
    url = "${renderer}/ghostty.mjs";
    hash = "sha256-3CG7IXtkSqONn3oQ4/4rXpOmhl3Pca7pR+JGvHASpv8=";
  };
  frames = pkgs.fetchurl {
    url = "${renderer}/frames.mjs";
    hash = "sha256-pJ+VkPcmFxC+PQKKR9UZ4XeatfO1KPYN2cOXWMvjVTE=";
  };
  check = pkgs.fetchurl {
    url = "${renderer}/renderer-check.mjs";
    hash = "sha256-kowDzz7ihc0MXZRfOOXBmU3V73J/DDd0788hGnSdSdc=";
  };
in {
  inherit adapter;
  source = pkgs.fetchurl {
    url = "${editor}/LineEditor.elm";
    hash = "sha256-+H6eCpHD1NW6vtiRHkPFMDZdXzPGyyDT5eCYjaQPxmc=";
  };
  license = pkgs.fetchurl {
    url = "${editor}/LICENSE";
    hash = "sha256-Iz258IS7MCPDDBtGWsLOo6GMHKr2vEVcyrMWx/IxYnY=";
  };
  browserChecks = pkgs.runCommand "ghostty-web-checks" { } ''
    mkdir "$out"
    cp ${adapter} "$out/ghostty.mjs"
    cp ${frames} "$out/frames.mjs"
    cp ${check} "$out/renderer-check.mjs"
  '';
}
