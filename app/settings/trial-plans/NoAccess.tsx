import { TRIAL_PLANS_DICTS, type TrialPlansLang } from "@/lib/trial-plans-i18n";
import { Lock } from "@/components/ops/icons";

// Ops › Settings › Trial and plans for a role without the module (design v97).
export function TrialPlansNoAccess({ lang }: { lang: TrialPlansLang }) {
  const t = TRIAL_PLANS_DICTS[lang];
  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[22px] font-bold min-[900px]:text-[28px]">{t.title}</h1>
        <p className="m-0 text-[15px] leading-[1.6] text-[#4B5563]">{t.lead}</p>
      </div>
      <div className="flex flex-col items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-white px-6 py-11 text-center">
        <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#F3F4F6] text-[#374151]">
          <Lock size={24} />
        </span>
        <h2 className="m-0 text-[19px] font-bold">{t.noAccessTitle}</h2>
        <p className="m-0 max-w-[460px] text-[15px] leading-[1.6] text-[#4B5563]">{t.noAccessText}</p>
      </div>
    </div>
  );
}
