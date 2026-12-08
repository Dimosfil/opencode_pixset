import { useCommand } from "@/shell/commands/command"
import { useLanguage } from "@/runtime/i18n/language"
import { useSettingsSurface } from "./surface"
import type { SettingsRootTab } from "./surface"

export const settingsOpenCommand = { id: "settings.open", keybind: "mod+comma" }
export const settingsAboutCommand = { id: "settings.about" }

export const settingsOpenWindowCommand = { id: "settings.openWindow", keybind: "mod+shift+comma" }

export function useSettingsDialog(defaultValue?: SettingsRootTab) {
  const settings = useSettingsSurface()

  return () => settings.open(defaultValue)
}

export function useSettingsCommand() {
  const command = useCommand()
  const language = useLanguage()
  const show = useSettingsDialog()
  const showAbout = useSettingsDialog("about")
  const openWindow = useSettingsOpenWindowOptions()

  command.register("settings", () => [
    {
      ...settingsOpenCommand,
      title: language.t("command.settings.open"),
      category: language.t("command.category.settings"),
      onSelect: show,
    },
    {
      ...settingsAboutCommand,
      title: language.t("desktop.menu.about"),
      category: language.t("command.category.settings"),
      onSelect: showAbout,
    },
    ...openWindow(),
  ])

  return show
}

/** Registers the shortcut that pops inline Settings into its own window. */
export function useSettingsOpenWindowCommand() {
  const command = useCommand()
  const openWindow = useSettingsOpenWindowOptions()

  command.register("settings.openWindow", openWindow)
}

function useSettingsOpenWindowOptions() {
  const language = useLanguage()
  const settings = useSettingsSurface()

  return () =>
    settings.canPopOut()
      ? [
          {
            ...settingsOpenWindowCommand,
            title: language.t("command.settings.openWindow"),
            category: language.t("command.category.settings"),
            onSelect: () => void settings.popOut(),
          },
        ]
      : []
}
