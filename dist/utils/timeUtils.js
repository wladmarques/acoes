"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TimeUtils = void 0;
const env_1 = require("../config/env");
/**
 * Utilitários para formatação e manipulação de datas e horários no fuso horário configurado (padrão: America/Belem).
 */
class TimeUtils {
    static getNow(timezone = env_1.env.TIMEZONE) {
        return new Date();
    }
    static formatDateTimePtBr(date, timezone = env_1.env.TIMEZONE) {
        const d = typeof date === 'string' ? new Date(date) : date;
        return new Intl.DateTimeFormat('pt-BR', {
            timeZone: timezone,
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        }).format(d);
    }
    static formatDatePtBr(dateStr) {
        // espera YYYY-MM-DD
        const parts = dateStr.split('-');
        if (parts.length === 3) {
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        return dateStr;
    }
    static formatTimePtBr(timeStr) {
        // espera HH:MM
        return timeStr;
    }
    /**
     * Diferença (ms) entre o horário local do fuso informado e o UTC em um instante.
     * Ex.: America/Belem (UTC-3) → -10800000.
     */
    static offsetFusoMs(instante, timezone = env_1.env.TIMEZONE) {
        try {
            const partes = new Intl.DateTimeFormat('en-US', {
                timeZone: timezone,
                hourCycle: 'h23',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            }).formatToParts(instante);
            const v = (t) => Number(partes.find(p => p.type === t)?.value);
            const comoUtc = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'), v('second'));
            return comoUtc - Math.floor(instante.getTime() / 1000) * 1000;
        }
        catch {
            return 0;
        }
    }
    /**
     * Converte "YYYY-MM-DD" + "HH:MM" (horário da cidade) no instante real correspondente,
     * independentemente do fuso do servidor (a Square Cloud roda em UTC).
     */
    static parseDateAndTime(dateStr, timeStr, timezone = env_1.env.TIMEZONE) {
        const [year, month, day] = dateStr.split('-').map(Number);
        const [hour, minute] = timeStr.split(':').map(Number);
        const palpiteUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
        const offset = TimeUtils.offsetFusoMs(new Date(palpiteUtc), timezone);
        let instante = palpiteUtc - offset;
        // Reajuste para datas próximas a mudanças de horário de verão
        const offset2 = TimeUtils.offsetFusoMs(new Date(instante), timezone);
        if (offset2 !== offset)
            instante = palpiteUtc - offset2;
        return new Date(instante);
    }
    /** Data de hoje (YYYY-MM-DD) no fuso da cidade. */
    static hojeNoFuso(timezone = env_1.env.TIMEZONE, agora = new Date()) {
        try {
            return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
        }
        catch {
            return agora.toISOString().slice(0, 10);
        }
    }
    /** Hora atual (HH:MM) no fuso da cidade. */
    static horaAtualNoFuso(timezone = env_1.env.TIMEZONE, agora = new Date()) {
        try {
            return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).format(agora);
        }
        catch {
            return agora.toISOString().slice(11, 16);
        }
    }
    /** Soma (ou subtrai) dias de uma data YYYY-MM-DD. */
    static somarDias(dateStr, dias) {
        const [y, m, d] = dateStr.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
    }
    /** Dia da semana de uma data YYYY-MM-DD (0 = domingo ... 6 = sábado). */
    static diaDaSemana(dateStr) {
        const [y, m, d] = dateStr.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    }
    /** true se o horário ainda não começou (no fuso da cidade). */
    static isVigente(dateStr, timeStr, timezone = env_1.env.TIMEZONE, agora = new Date()) {
        const hoje = TimeUtils.hojeNoFuso(timezone, agora);
        if (dateStr > hoje)
            return true;
        if (dateStr < hoje)
            return false;
        return timeStr > TimeUtils.horaAtualNoFuso(timezone, agora);
    }
    static isHorarioValido(dateStr, timeStr, antecedenciaMinutos = env_1.env.ANTECEDENCIA_MINIMA_MINUTOS, maxDias = env_1.env.MAX_DIAS_AGENDAMENTO, timezone = env_1.env.TIMEZONE) {
        const agora = new Date();
        const dataHoraAcao = TimeUtils.parseDateAndTime(dateStr, timeStr, timezone);
        const diffMs = dataHoraAcao.getTime() - agora.getTime();
        const diffMinutos = Math.floor(diffMs / (1000 * 60));
        if (diffMinutos < antecedenciaMinutos) {
            return {
                valido: false,
                motivo: `O agendamento requer no mínimo ${antecedenciaMinutos} minutos de antecedência.`
            };
        }
        const diffDias = diffMs / (1000 * 60 * 60 * 24);
        if (diffDias > maxDias) {
            return {
                valido: false,
                motivo: `Não é permitido agendar ações com mais de ${maxDias} dias de antecedência.`
            };
        }
        return { valido: true };
    }
}
exports.TimeUtils = TimeUtils;
//# sourceMappingURL=timeUtils.js.map