{
  description = "Keen development shell. Toolchain only — project packages stay in npm and Cargo.";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
    in {
      devShells = nixpkgs.lib.genAttrs systems (system:
        let
          pkgs = import nixpkgs { inherit system; };
          linuxTauri = with pkgs; [
            pkg-config
            glib
            gtk3
            webkitgtk_4_1
            libsoup_3
            cairo
            gdk-pixbuf
            pango
            atk
            librsvg
            openssl
            dbus
            libx11
            libxcb
            libxkbcommon
          ];
          darwinTauri = with pkgs.darwin.apple_sdk.frameworks; [
            AppKit
            WebKit
            Security
            CoreFoundation
            Foundation
            Cocoa
            CoreServices
          ];
        in {
          default = pkgs.mkShell {
            packages = with pkgs; [
              rustc
              cargo
              rustfmt
              clippy
              nodejs_22
            ] ++ pkgs.lib.optionals pkgs.stdenv.hostPlatform.isLinux linuxTauri
              ++ pkgs.lib.optionals pkgs.stdenv.hostPlatform.isDarwin darwinTauri;
          };
        });
    };
}
