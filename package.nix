{ pkgs ? import <nixpkgs> {} }:
pkgs.buildNpmPackage {
  pname = "pi-read-aloud";
  version = "0.1.0";
  src = ./.;
  npmDepsHash = "sha256-sWeiBBaISjUdXwXTnpyo6ZrR8nDbTvavVnZCqIHnDAg=";
  npmFlags = [ "--ignore-scripts" ];
  dontNpmBuild = true;
}
