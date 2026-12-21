import type { ConjugationFormCode } from '@sakura/shared';

export function cleanConnector(raw: string): string {
  return raw
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/【[^】]*】/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/^[A-Za-z0-9()（）\s]+/, '')
    .split(/[／/]/)[0]!
    .split(/[〜～~…・＋+]/)[0]!
    .split(/\.\.\./)[0]!
    .replace(/[()（）].*$/, '')
    .replace(/[A-Za-z0-9]+/g, '')
    .replace(/^[〜～~\s+・]+/, '')
    .replace(/[\s+。、・]+$/, '')
    .replace(/\s+/g, '')
    .trim();
}

export function sanitizeCompatibilityAffixes(
  form: ConjugationFormCode,
  prefixJaRaw: string,
  suffixJaRaw: string,
  suffixKanaRaw: string
): { prefixJa: string; suffixJa: string; suffixKana: string } {
  const prefixJa = cleanConnector(prefixJaRaw || '').slice(0, 30);
  let suffixJa = cleanConnector(suffixJaRaw || '');
  let suffixKana = cleanConnector(suffixKanaRaw || '');

  // 1. If suffix duplicates prefix (e.g. pre='なかなか', suf='なかなかない' or suf='なかなか'), strip prefix from suffix
  if (prefixJa && suffixJa) {
    if (suffixJa === prefixJa) {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith(prefixJa)) {
      suffixJa = suffixJa.slice(prefixJa.length).trim();
      if (suffixKana.startsWith(prefixJa)) {
        suffixKana = suffixKana.slice(prefixJa.length).trim();
      } else {
        suffixKana = suffixJa;
      }
    }
  }

  // 2. Strip duplicated conjugation endings that are ALREADY produced by conjugateWord(word, form)
  const stripLeading = (jaPrefix: string, kanaPrefix = jaPrefix) => {
    if (suffixJa.startsWith(jaPrefix)) {
      suffixJa = suffixJa.slice(jaPrefix.length);
      if (suffixKana.startsWith(kanaPrefix)) {
        suffixKana = suffixKana.slice(kanaPrefix.length);
      } else if (suffixKana.startsWith(jaPrefix)) {
        suffixKana = suffixKana.slice(jaPrefix.length);
      } else {
        suffixKana = suffixJa;
      }
    }
  };

  if (form === 'nai') {
    if (suffixJa === 'ない' || suffixJa === 'ない形' || suffixJa === 'ないです') {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith('ない')) {
      stripLeading('ない');
    }
  } else if (form === 'te') {
    if (suffixJa === 'て' || suffixJa === 'て形' || suffixJa === 'で') {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith('て') && !suffixJa.startsWith('ては')) {
      stripLeading('て');
    }
  } else if (form === 'ta') {
    if (suffixJa === 'た' || suffixJa === 'た形' || suffixJa === 'だ') {
      suffixJa = '';
      suffixKana = '';
    } else if (
      suffixJa.startsWith('た') &&
      !/^(ため|たび|たい|たがる|たところ|たばかり|だけ|だらけ|だって|だの|だし|だろう|だっけ)/.test(suffixJa)
    ) {
      stripLeading('た');
    }
  } else if (form === 'conditional_ba') {
    if (suffixJa === 'ば' || suffixJa === 'ば形') {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith('ば')) {
      stripLeading('ば');
    }
  } else if (form === 'volitional') {
    if (suffixJa === 'よう' || suffixJa === 'おう' || suffixJa === 'よう形') {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith('よう')) {
      stripLeading('よう');
    } else if (suffixJa.startsWith('おう')) {
      stripLeading('おう');
    }
  } else if (form === 'potential') {
    if (suffixJa === 'られる' || suffixJa === 'える' || suffixJa === 'れる') {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith('られる')) {
      stripLeading('られる');
    } else if (suffixJa.startsWith('える')) {
      stripLeading('える');
    }
  } else if (form === 'passive') {
    if (suffixJa === 'られる' || suffixJa === 'れる') {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith('られる')) {
      stripLeading('られる');
    } else if (suffixJa.startsWith('れる')) {
      stripLeading('れる');
    }
  } else if (form === 'causative') {
    if (suffixJa === 'させる' || suffixJa === 'せる') {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith('させる')) {
      stripLeading('させる');
    } else if (suffixJa.startsWith('せる')) {
      stripLeading('せる');
    }
  } else if (form === 'masu') {
    if (suffixJa === 'ます') {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith('ます')) {
      stripLeading('ます');
    }
  } else if (form === 'noun_no') {
    if (suffixJa === 'の') {
      suffixJa = '';
      suffixKana = '';
    } else if (suffixJa.startsWith('の') && !/^(のに|ので|のみ|のなら)/.test(suffixJa)) {
      stripLeading('の');
    }
  } else if (form === 'adj_adverb') {
    if (suffixJa === 'く' || suffixJa === 'に') {
      suffixJa = '';
      suffixKana = '';
    }
  } else if (form === 'adj_na_modifier') {
    if (suffixJa === 'な') {
      suffixJa = '';
      suffixKana = '';
    } else if (
      suffixJa.startsWith('な') &&
      !/^(なりに|ながら|なら|など|なんて|なんか|なしに|なく|ない)/.test(suffixJa)
    ) {
      stripLeading('な');
    }
  }

  suffixJa = suffixJa.slice(0, 60);
  suffixKana = (suffixJa ? suffixKana || suffixJa : '').slice(0, 60);

  return { prefixJa, suffixJa, suffixKana };
}
