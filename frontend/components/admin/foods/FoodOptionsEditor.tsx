"use client";

import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Plus,
  Trash2,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import Button from "@/components/shared/Button";
import {
  MAX_OPTION_GROUPS,
  MAX_OPTIONS_PER_GROUP,
  type OptionGroupIssue,
  type OptionTranslationCompleteness,
} from "@/lib/foodOptions";
import type { FoodOption, FoodOptionGroup } from "@/types";

interface FoodOptionsEditorProps {
  groups: FoodOptionGroup[];
  issues: OptionGroupIssue[];
  issuesByGroup: Map<number, OptionGroupIssue[]>;
  translation: OptionTranslationCompleteness;
  onAddGroup: () => void;
  onUpdateGroup: (
    groupIndex: number,
    patch: Partial<FoodOptionGroup>,
  ) => void;
  onRemoveGroup: (groupIndex: number) => void;
  onMoveGroup: (groupIndex: number, direction: -1 | 1) => void;
  onAddOption: (groupIndex: number) => void;
  onRemoveOption: (groupIndex: number, optionIndex: number) => void;
  onMoveOption: (
    groupIndex: number,
    optionIndex: number,
    direction: -1 | 1,
  ) => void;
  onUpdateOption: (
    groupIndex: number,
    optionIndex: number,
    patch: Partial<FoodOption>,
  ) => void;
  onSetOptionDefault: (
    groupIndex: number,
    optionIndex: number,
    checked: boolean,
  ) => void;
}

export default function FoodOptionsEditor({
  groups,
  issues,
  issuesByGroup,
  translation,
  onAddGroup,
  onUpdateGroup,
  onRemoveGroup,
  onMoveGroup,
  onAddOption,
  onRemoveOption,
  onMoveOption,
  onUpdateOption,
  onSetOptionDefault,
}: FoodOptionsEditorProps) {
  const { t } = useLanguage();

  const describeOptionIssue = (issue: OptionGroupIssue): string => {
    switch (issue.code) {
      case "too_many_groups":
        return t(
          `Up to ${MAX_OPTION_GROUPS} option groups are allowed.`,
          `እስከ ${MAX_OPTION_GROUPS} የአማራጭ ቡድኖች ይፈቀዳሉ።`,
          `Hanga ${MAX_OPTION_GROUPS} gareewwan filannoo hayyamamu.`,
        );
      case "group_name_required":
        return t(
          "Give each option group an English name.",
          "ለእያንዳንዱ የአማራጭ ቡድን የእንግሊዝኛ ስም ይስጡ።",
          "Garee filannoo tokkoon tokkoon isaa maqaa Ingiliffaa kenni.",
        );
      case "group_description_too_long":
        return t(
          "Group descriptions must be 300 characters or fewer.",
          "የቡድን መግለጫዎች ከ300 ፊደላት መብለጥ የለባቸውም።",
          "Ibsi garee hanga arfaa 300 caaluu hin qabu.",
        );
      case "group_no_options":
        return t(
          "Add at least one option to this group.",
          "ወደዚህ ቡድን ቢያንስ አንድ አማራጭ ይጨምሩ።",
          "Garee kanaaf yoo xiqqaate filannoo tokko dabali.",
        );
      case "group_too_many_options":
        return t(
          `A group can have up to ${MAX_OPTIONS_PER_GROUP} options.`,
          `አንድ ቡድን ቢበዛ ${MAX_OPTIONS_PER_GROUP} አማራጮች ሊኖሩት ይችላል።`,
          `Gareen tokko hanga ${MAX_OPTIONS_PER_GROUP} filannoo qabaachuu danda'a.`,
        );
      case "group_min_out_of_range":
        return t(
          "Minimum selections must be between 0 and 20.",
          "አነስተኛ ምርጫ ከ0 እስከ 20 መሆን አለበት።",
          "Filannoon xiqqaan 0 fi 20 gidduu ta'uu qaba.",
        );
      case "group_max_out_of_range":
        return t(
          "Maximum selections must be between 1 and 20.",
          "ከፍተኛ ምርጫ ከ1 እስከ 20 መሆን አለበት።",
          "Filannoon guddaan 1 fi 20 gidduu ta'uu qaba.",
        );
      case "group_min_exceeds_max":
        return t(
          "Minimum selections cannot exceed maximum selections.",
          "አነስተኛ ምርጫ ከከፍተኛ ምርጫ መብለጥ አይችልም።",
          "Filannoon xiqqaan filannoo guddaa caaluu hin danda'u.",
        );
      case "group_required_min":
        return t(
          "Required groups must allow at least 1 selection.",
          "አስፈላጊ ቡድኖች ቢያንስ 1 ምርጫ መፍቀድ አለባቸው።",
          "Gareewwan barbaachisan yoo xiqqaate filannoo 1 hayyamuu qabu.",
        );
      case "group_required_no_available":
        return t(
          "Required groups need at least one available option.",
          "አስፈላጊ ቡድኖች ቢያንስ አንድ የሚገኝ አማራጭ ያስፈልጋቸዋል።",
          "Gareewwan barbaachisan yoo xiqqaate filannoo argamu tokko barbaadu.",
        );
      case "option_name_required":
        return t(
          "Give each option an English name.",
          "ለእያንዳንዱ አማራጭ የእንግሊዝኛ ስም ይስጡ።",
          "Filannoo tokkoon tokkoon isaa maqaa Ingiliffaa kenni.",
        );
      case "option_name_too_long":
        return t(
          "Option names must be 120 characters or fewer.",
          "የአማራጭ ስሞች ከ120 ፊደላት መብለጥ የለባቸውም።",
          "Maqaan filannoo hanga arfaa 120 caaluu hin qabu.",
        );
      case "option_delta_invalid":
        return t(
          "Price change must be between 0 and 1,000,000 ETB.",
          "የዋጋ ለውጥ ከ0 እስከ 1,000,000 ብር መሆን አለበት።",
          "Jijjiiramni gatii 0 fi 1,000,000 ETB gidduu ta'uu qaba.",
        );
      case "option_duplicate_id":
        return t(
          "Option ids must be unique within a group.",
          "የአማራጭ መለያዎች በአንድ ቡድን ውስጥ ልዩ መሆን አለባቸው።",
          "Eenyummanni filannoo garee tokko keessatti adda ta'uu qaba.",
        );
      case "group_defaults_exceed_max":
        return t(
          "Default options cannot exceed the maximum selections.",
          "ነባሪ አማራጮች ከከፍተኛ ምርጫ መብለጥ አይችሉም።",
          "Filannoonni durtii filannoo guddaa caaluu hin danda'an.",
        );
      default:
        return t(
          "Check the option group settings.",
          "የአማራጭ ቡድን ቅንብሮችን ያረጋግጡ።",
          "Qindaa'ina garee filannoo ilaali.",
        );
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-muted">
            {t("Options & modifiers", "አማራጮች እና ማሻሻያዎች", "Filannoo fi Jijjiirama")}{" "}
            <span className="font-normal text-on-surface-faint tabular-nums">
              ({groups.length}/{MAX_OPTION_GROUPS})
            </span>
          </h3>
          <p className="mt-0.5 text-[11px] leading-relaxed text-on-surface-faint">
            {t(
              "Add groups (e.g. Size, Spice level) and the options customers can choose.",
              "ቡድኖችን (ለምሳሌ መጠን፣ የቅመም ደረጃ) እና ደንበኞች ሊመርጡት የሚችሉ አማራጮችን ይጨምሩ።",
              "Gareewwan (fkn. Hanga, Sadarkaa Qaraa) fi filannoo maamiltoonni filachuu danda'an dabali.",
            )}
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon={<Plus className="h-3.5 w-3.5" />}
          disabled={groups.length >= MAX_OPTION_GROUPS}
          onClick={onAddGroup}
        >
          {t("Add option group", "የአማራጭ ቡድን ጨምር", "Garee filannoo dabali")}
        </Button>
      </div>

      {groups.length > 0 && !translation.complete && (
        <p
          role="status"
          className="flex items-start gap-1.5 rounded-lg border border-warning/30 bg-warning-container/60 px-2.5 py-2 text-[11px] font-medium leading-relaxed text-on-warning-container"
        >
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          {t(
            `Option translation hint: ${translation.groupsMissingAm + translation.optionsMissingAm} missing Amharic and ${translation.groupsMissingOm + translation.optionsMissingOm} missing Afaan Oromoo names.`,
            `የአማራጭ ትርጉም ማስታወሻ፦ ${translation.groupsMissingAm + translation.optionsMissingAm} የአማርኛ እና ${translation.groupsMissingOm + translation.optionsMissingOm} የአፋን ኦሮሞ ስሞች ጎድተዋል።`,
            `Yaadannoo hiikaa filannoo: maqaa Amaariffaa ${translation.groupsMissingAm + translation.optionsMissingAm} fi maqaa Afaan Oromoo ${translation.groupsMissingOm + translation.optionsMissingOm} hafan.`,
          )}
        </p>
      )}

      {issues
        .filter((issue) => issue.code === "too_many_groups")
        .map((issue) => (
          <p
            key={issue.code}
            role="alert"
            className="text-xs font-semibold text-danger"
          >
            {describeOptionIssue(issue)}
          </p>
        ))}

      {groups.length === 0 && (
        <p className="rounded-lg border border-dashed border-outline-variant/60 px-3 py-4 text-center text-[11px] text-on-surface-faint">
          {t(
            "No options yet. Customers can add this dish directly from the menu.",
            "እስካሁን አማራጮች የለም። ደንበኞች ይህን ምግብ ከምናሌው ላይ በቀጥታ ማከል ይችላሉ።",
            "Ammaaf filannoon hin jiru. Maamiltoonni nyaata kana menyuu irraa kallattiin dabaluu danda'u.",
          )}
        </p>
      )}

      {groups.map((group, groupIndex) => {
        const groupIssues = issuesByGroup.get(groupIndex) ?? [];
        const missingGroupAm =
          (!group.nameAm || !group.nameAm.trim() ? 1 : 0) +
          group.options.filter(
            (option) => !option.nameAm || !option.nameAm.trim(),
          ).length;
        const missingGroupOm =
          (!group.nameOm || !group.nameOm.trim() ? 1 : 0) +
          group.options.filter(
            (option) => !option.nameOm || !option.nameOm.trim(),
          ).length;
        return (
          <div
            key={group.id}
            className="space-y-3 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-on-surface">
                  <span className="mr-1.5 tabular-nums text-on-surface-faint">
                    {groupIndex + 1}.
                  </span>
                  {group.name.trim() ||
                    t("Untitled group", "ርዕስ የሌለው ቡድን", "Garee mataa hin qabne")}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-surface-muted">
                    <input
                      type="checkbox"
                      checked={group.isActive !== false}
                      onChange={(event) =>
                        onUpdateGroup(groupIndex, {
                          isActive: event.target.checked,
                        })
                      }
                      className="rounded border-outline-variant accent-primary"
                    />
                    {t("Active", "ንቁ", "Sochii jira")}
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-surface-muted">
                    <input
                      type="checkbox"
                      checked={Boolean(group.required)}
                      onChange={(event) => {
                        const required = event.target.checked;
                        onUpdateGroup(groupIndex, {
                          required,
                          ...(required
                            ? {
                                minSelections: Math.max(
                                  1,
                                  Number(group.minSelections) || 0,
                                ),
                              }
                            : {}),
                        });
                      }}
                      className="rounded border-outline-variant accent-primary"
                    />
                    {t("Required", "ያስፈልጋል", "Barbaachisa")}
                  </label>
                  {missingGroupAm > 0 || missingGroupOm > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning-container px-2 py-0.5 text-[10px] font-semibold text-on-warning-container">
                      <AlertTriangle
                        className="h-2.5 w-2.5"
                        aria-hidden="true"
                      />
                      {t(
                        `Missing AM: ${missingGroupAm}, OM: ${missingGroupOm}`,
                        `የጎደለ አማ: ${missingGroupAm}፣ ኦሮ: ${missingGroupOm}`,
                        `Hafe AM: ${missingGroupAm}, OM: ${missingGroupOm}`,
                      )}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-success">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      {t(
                        "Translations complete",
                        "ትርጉሞች ተሟልተዋል",
                        "Hiikni guutameera",
                      )}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={groupIndex === 0}
                  onClick={() => onMoveGroup(groupIndex, -1)}
                  aria-label={t(
                    "Move group up",
                    "ቡድኑን ወደ ላይ አንቀሳቅስ",
                    "Garee ol sochoosi",
                  )}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-outline-variant/60 text-on-surface-muted hover:bg-surface-container disabled:opacity-35"
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={groupIndex === groups.length - 1}
                  onClick={() => onMoveGroup(groupIndex, 1)}
                  aria-label={t(
                    "Move group down",
                    "ቡድኑን ወደ ታች አንቀሳቅስ",
                    "Garee gadi sochoosi",
                  )}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-outline-variant/60 text-on-surface-muted hover:bg-surface-container disabled:opacity-35"
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveGroup(groupIndex)}
                  aria-label={t(
                    "Remove option group",
                    "የአማራጭ ቡድን አስወግድ",
                    "Garee filannoo haqi",
                  )}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-danger hover:bg-danger-container"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                [
                  {
                    key: "name",
                    label: t("Group name (EN)", "የቡድን ስም (EN)", "Maqaa garee (EN)"),
                  },
                  {
                    key: "nameAm",
                    label: t("Group name (AM)", "የቡድን ስም (AM)", "Maqaa garee (AM)"),
                  },
                  {
                    key: "nameOm",
                    label: t("Group name (OM)", "የቡድን ስም (OM)", "Maqaa garee (OM)"),
                  },
                ] as const
              ).map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`option-group-${groupIndex}-${field.key}`}
                    className="mb-1 block text-[11px] font-semibold text-on-surface"
                  >
                    {field.label}
                  </label>
                  <input
                    id={`option-group-${groupIndex}-${field.key}`}
                    value={group[field.key] ?? ""}
                    maxLength={120}
                    onChange={(event) =>
                      onUpdateGroup(groupIndex, {
                        [field.key]: event.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <details className="rounded-lg border border-outline-variant/40 bg-surface-container-low/40 px-2.5 py-2">
              <summary className="cursor-pointer text-[11px] font-semibold text-on-surface-muted">
                {t(
                  "Group description (optional)",
                  "የቡድን መግለጫ (አማራጭ)",
                  "Ibsa garee (filannoo)",
                )}
              </summary>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    {
                      key: "description",
                      label: t("Description (EN)", "መግለጫ (EN)", "Ibsa (EN)"),
                    },
                    {
                      key: "descriptionAm",
                      label: t("Description (AM)", "መግለጫ (AM)", "Ibsa (AM)"),
                    },
                    {
                      key: "descriptionOm",
                      label: t("Description (OM)", "መግለጫ (OM)", "Ibsa (OM)"),
                    },
                  ] as const
                ).map((field) => (
                  <div key={field.key}>
                    <label
                      htmlFor={`option-group-${groupIndex}-${field.key}`}
                      className="mb-1 block text-[11px] font-semibold text-on-surface"
                    >
                      {field.label}
                    </label>
                    <input
                      id={`option-group-${groupIndex}-${field.key}`}
                      value={group[field.key] ?? ""}
                      maxLength={300}
                      onChange={(event) =>
                        onUpdateGroup(groupIndex, {
                          [field.key]: event.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </details>

            <div className="grid grid-cols-2 gap-2 sm:max-w-md">
              <div>
                <label
                  htmlFor={`option-group-${groupIndex}-min`}
                  className="mb-1 block text-[11px] font-semibold text-on-surface"
                >
                  {t("Minimum selections", "አነስተኛ ምርጫ", "Filannoo xiqqaa")}
                </label>
                <input
                  id={`option-group-${groupIndex}-min`}
                  type="number"
                  min={group.required ? 1 : 0}
                  max={MAX_OPTIONS_PER_GROUP}
                  value={group.minSelections ?? 0}
                  onChange={(event) => {
                    const next = Math.max(
                      0,
                      Math.min(
                        MAX_OPTIONS_PER_GROUP,
                        Math.floor(Number(event.target.value) || 0),
                      ),
                    );
                    onUpdateGroup(groupIndex, {
                      minSelections: group.required ? Math.max(1, next) : next,
                    });
                  }}
                  className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor={`option-group-${groupIndex}-max`}
                  className="mb-1 block text-[11px] font-semibold text-on-surface"
                >
                  {t("Maximum selections", "ከፍተኛ ምርጫ", "Filannoo guddaa")}
                </label>
                <input
                  id={`option-group-${groupIndex}-max`}
                  type="number"
                  min={1}
                  max={MAX_OPTIONS_PER_GROUP}
                  value={group.maxSelections ?? 1}
                  onChange={(event) =>
                    onUpdateGroup(groupIndex, {
                      maxSelections: Math.max(
                        1,
                        Math.min(
                          MAX_OPTIONS_PER_GROUP,
                          Math.floor(Number(event.target.value) || 1),
                        ),
                      ),
                    })
                  }
                  className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>
            <p className="text-[11px] text-on-surface-faint">
              {t(
                "Max 1 shows radio buttons; max above 1 shows checkboxes.",
                "ከፍተኛ 1 የራዲዮ አዝራሮችን ያሳያል፤ ከ1 በላይ ደግሞ ምልክት ሳጥኖችን ያሳያል።",
                "Guddaan 1 unka raadiyoo agarsiisa; 1 ol immoo saanduqa filannoo agarsiisa.",
              )}
            </p>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-muted">
                  {t("Options", "አማራጮች", "Filannoo")}{" "}
                  <span className="font-normal tabular-nums">
                    ({group.options.length}/{MAX_OPTIONS_PER_GROUP})
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  disabled={group.options.length >= MAX_OPTIONS_PER_GROUP}
                  onClick={() => onAddOption(groupIndex)}
                >
                  {t("Add option", "አማራጭ ጨምር", "Filannoo dabali")}
                </Button>
              </div>

              {group.options.map((option, optionIndex) => (
                <div
                  key={option.id}
                  className="space-y-2 rounded-lg border border-outline-variant/50 bg-surface-container-low/50 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-on-surface-muted">
                      {t(
                        `Option ${optionIndex + 1}`,
                        `አማራጭ ${optionIndex + 1}`,
                        `Filannoo ${optionIndex + 1}`,
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={optionIndex === 0}
                        onClick={() =>
                          onMoveOption(groupIndex, optionIndex, -1)
                        }
                        aria-label={t(
                          "Move option up",
                          "አማራጩን ወደ ላይ አንቀሳቅስ",
                          "Filannoo ol sochoosi",
                        )}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container disabled:opacity-35"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={optionIndex === group.options.length - 1}
                        onClick={() =>
                          onMoveOption(groupIndex, optionIndex, 1)
                        }
                        aria-label={t(
                          "Move option down",
                          "አማራጩን ወደ ታች አንቀሳቅስ",
                          "Filannoo gadi sochoosi",
                        )}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container disabled:opacity-35"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={group.options.length <= 1}
                        onClick={() => onRemoveOption(groupIndex, optionIndex)}
                        aria-label={t(
                          "Remove option",
                          "አማራጭ አስወግድ",
                          "Filannoo haqi",
                        )}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-danger hover:bg-danger-container disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        {
                          key: "name",
                          label: t("Option name (EN)", "የአማራጭ ስም (EN)", "Maqaa filannoo (EN)"),
                        },
                        {
                          key: "nameAm",
                          label: t("Option name (AM)", "የአማራጭ ስም (AM)", "Maqaa filannoo (AM)"),
                        },
                        {
                          key: "nameOm",
                          label: t("Option name (OM)", "የአማራጭ ስም (OM)", "Maqaa filannoo (OM)"),
                        },
                      ] as const
                    ).map((field) => (
                      <div key={field.key}>
                        <label
                          htmlFor={`option-${groupIndex}-${optionIndex}-${field.key}`}
                          className="mb-1 block text-[11px] font-semibold text-on-surface"
                        >
                          {field.label}
                        </label>
                        <input
                          id={`option-${groupIndex}-${optionIndex}-${field.key}`}
                          value={option[field.key] ?? ""}
                          maxLength={120}
                          onChange={(event) =>
                            onUpdateOption(groupIndex, optionIndex, {
                              [field.key]: event.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                    <div className="w-32">
                      <label
                        htmlFor={`option-${groupIndex}-${optionIndex}-delta`}
                        className="mb-1 block text-[11px] font-semibold text-on-surface"
                      >
                        {t("Extra price (ETB)", "ተጨማሪ ዋጋ (ብር)", "Gatii dabalataa (ETB)")}
                      </label>
                      <input
                        id={`option-${groupIndex}-${optionIndex}-delta`}
                        type="number"
                        min={0}
                        max={1_000_000}
                        step="0.01"
                        value={option.priceDelta ?? 0}
                        onChange={(event) =>
                          onUpdateOption(groupIndex, optionIndex, {
                            priceDelta: Math.max(
                              0,
                              Number(event.target.value) || 0,
                            ),
                          })
                        }
                        className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1.5 pb-1.5 text-xs font-semibold text-on-surface">
                      <input
                        type="checkbox"
                        checked={Boolean(option.isDefault)}
                        onChange={(event) =>
                          onSetOptionDefault(
                            groupIndex,
                            optionIndex,
                            event.target.checked,
                          )
                        }
                        className="rounded border-outline-variant accent-primary"
                      />
                      {t("Default", "ነባሪ", "Durtii")}
                    </label>
                    <label className="inline-flex items-center gap-1.5 pb-1.5 text-xs font-semibold text-on-surface">
                      <input
                        type="checkbox"
                        checked={option.isAvailable !== false}
                        onChange={(event) =>
                          onUpdateOption(groupIndex, optionIndex, {
                            isAvailable: event.target.checked,
                          })
                        }
                        className="rounded border-outline-variant accent-primary"
                      />
                      {t("Available", "ይገኛል", "Argama")}
                    </label>
                    {((!option.nameAm || !option.nameAm.trim()) ||
                      (!option.nameOm || !option.nameOm.trim())) && (
                      <span className="pb-1.5 text-[10px] font-semibold text-warning">
                        {t(
                          "AM/OM name missing",
                          "የአማ/ኦሮ ስም የለም",
                          "Maqaan AM/OM hin jiru",
                        )}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {groupIssues.length > 0 && (
              <ul
                aria-live="polite"
                className="space-y-1 rounded-lg border border-danger/30 bg-danger-container/50 px-2.5 py-2 text-[11px] font-medium text-on-danger-container"
              >
                {groupIssues.map((issue, issueIndex) => (
                  <li
                    key={`${issue.code}-${issueIndex}`}
                    className="flex items-start gap-1.5"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-3 w-3 shrink-0"
                      aria-hidden="true"
                    />
                    {describeOptionIssue(issue)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
