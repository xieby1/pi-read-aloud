# Home Manager module for NixOS: installs the extension, PI WEB plugin,
# Kokoro model and mpv without relying on prebuilt unpatched native binaries.
{ pkgs, lib, ... }:
let
  extension = import ./package.nix { inherit pkgs; };
  model = import ./synthesis/kokoro/model.nix { inherit pkgs; };
  packageDir = extension + "/lib/node_modules/pi-read-aloud";
in lib.mkIf (builtins.elem pkgs.stdenv.hostPlatform.system [ "x86_64-linux" "aarch64-linux" ]) {
  home.file.".pi/agent/extensions/pi-read-aloud".source = packageDir;
  home.file.".local/state/pi-web/plugins/pi-read-aloud".source = packageDir;
  home.file.".pi/models/tts/${model.modelId}".source = model;
  home.packages = [ pkgs.mpv-unwrapped ];
}
