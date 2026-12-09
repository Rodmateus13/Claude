// Sentinela - supressor automático de microfonia
// Núcleo de DSP em C++ puro (sem JUCE), para poder ser testado sozinho.
//
// Ideia geral:
//   entrada -> banco de filtros notch (fixos + ao vivo) -> deslocador de frequência opcional -> saída
//                      |
//                      +-> análise FFT (detector de microfonia) -> cria/aprofunda/solta notches
//
// O detector combina critérios espectrais e temporais descritos na literatura
// (van Waterschoot & Moonen, "Fifty years of acoustic feedback control", 2011):
//   PAPR  - pico em relação à média do espectro
//   PNPR  - pico em relação aos vizinhos (tom puro, estreito)
//   PHPR  - pico sem série harmônica (microfonia é senoidal; voz e instrumentos têm harmônicos)
//   IPMP  - persistência do pico ao longo dos quadros
//   IMSD  - magnitude crescendo de forma regular (linear em dB)
// Latência de áudio: zero. A análise só controla os filtros.

#pragma once

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <complex>
#include <cstdint>
#include <vector>

namespace sentinela
{

constexpr double kPi = 3.14159265358979323846;

//==============================================================================
// FFT radix-2 simples (complexa, in-place). Rodamos uma FFT a cada ~10 ms: é barato.
class Fft
{
public:
    void init (int n)
    {
        size = n;
        rev.assign ((size_t) n, 0);
        int bits = 0;
        while ((1 << bits) < n) ++bits;
        for (int i = 0; i < n; ++i)
        {
            int r = 0;
            for (int b = 0; b < bits; ++b)
                if (i & (1 << b)) r |= 1 << (bits - 1 - b);
            rev[(size_t) i] = r;
        }
        tw.resize ((size_t) n / 2);
        for (int i = 0; i < n / 2; ++i)
            tw[(size_t) i] = std::polar (1.0f, (float) (-2.0 * kPi * i / n));
    }

    void forward (std::complex<float>* d) const
    {
        for (int i = 0; i < size; ++i)
            if (i < rev[(size_t) i]) std::swap (d[i], d[rev[(size_t) i]]);

        for (int len = 2; len <= size; len <<= 1)
        {
            const int half = len / 2, step = size / len;
            for (int i = 0; i < size; i += len)
                for (int j = 0; j < half; ++j)
                {
                    auto t = d[i + j + half] * tw[(size_t) (j * step)];
                    d[i + j + half] = d[i + j] - t;
                    d[i + j] += t;
                }
        }
    }

    int getSize() const { return size; }

private:
    int size = 0;
    std::vector<int> rev;
    std::vector<std::complex<float>> tw;
};

//==============================================================================
// Filtro "bell" (peaking) em SVF topologia TPT (Zavalishin / Simper).
// Aceita mudança de coeficientes sem estalos, ideal para notches que se movem.
struct BellCoeffs
{
    double a1 = 1, a2 = 0, a3 = 0, m1 = 0;

    void set (double fs, double freq, double q, double gainDb)
    {
        freq = std::clamp (freq, 10.0, fs * 0.49);
        const double A = std::pow (10.0, gainDb / 40.0);
        const double g = std::tan (kPi * freq / fs);
        const double k = 1.0 / (q * A);
        a1 = 1.0 / (1.0 + g * (g + k));
        a2 = g * a1;
        a3 = g * a2;
        m1 = k * (A * A - 1.0);
    }

    // Resposta em magnitude (dB) do bell (protótipo analógico equivalente), usada na tela.
    static double magnitudeDb (double f, double f0, double q, double gainDb)
    {
        if (std::abs (gainDb) < 1e-3) return 0.0;
        const double A = std::pow (10.0, gainDb / 40.0);
        const double w = f / f0;
        const double re = 1.0 - w * w;
        const double num = re * re + (w * A / q) * (w * A / q);
        const double den = re * re + (w / (A * q)) * (w / (A * q));
        return 10.0 * std::log10 (std::max (num / den, 1e-12));
    }
};

struct SvfState
{
    double ic1 = 0, ic2 = 0;

    inline float process (float x, const BellCoeffs& c)
    {
        const double v0 = x;
        const double v3 = v0 - ic2;
        const double v1 = c.a1 * ic1 + c.a2 * v3;
        const double v2 = ic2 + c.a2 * ic1 + c.a3 * v3;
        ic1 = 2.0 * v1 - ic1;
        ic2 = 2.0 * v2 - ic2;
        return (float) (v0 + c.m1 * v1);
    }

    void reset() { ic1 = ic2 = 0; }
};

//==============================================================================
// Deslocador de frequência (single sideband) com par de all-pass em quadratura
// (coeficientes de Olli Niemitalo). Latência praticamente nula.
class FrequencyShifter
{
public:
    void reset()
    {
        for (auto& s : stA) s = {};
        for (auto& s : stB) s = {};
        delayA = 0;
    }

    // Retorna o par (I, Q) em quadratura para a amostra x.
    inline void analytic (float x, double& I, double& Q)
    {
        double a = x, b = x;
        for (int i = 0; i < 4; ++i) a = stA[(size_t) i].tick (a, kA[i]);
        for (int i = 0; i < 4; ++i) b = stB[(size_t) i].tick (b, kB[i]);
        I = delayA;  // ramo A atrasado de 1 amostra
        delayA = a;
        Q = b;
    }

private:
    struct AP2 // y[n] = c*(x[n] + y[n-2]) - x[n-2]
    {
        double x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        inline double tick (double x, double c)
        {
            const double y = c * (x + y2) - x2;
            x2 = x1; x1 = x; y2 = y1; y1 = y;
            return y;
        }
    };

    static constexpr double kA[4] = { 0.6923878 * 0.6923878, 0.9360654322959 * 0.9360654322959,
                                      0.9882295226860 * 0.9882295226860, 0.9987488452737 * 0.9987488452737 };
    static constexpr double kB[4] = { 0.4021921162426 * 0.4021921162426, 0.8561710882420 * 0.8561710882420,
                                      0.9722909545651 * 0.9722909545651, 0.9952884791278 * 0.9952884791278 };
    std::array<AP2, 4> stA {}, stB {};
    double delayA = 0;
};

//==============================================================================
struct Settings
{
    bool  enabled        = true;
    float sensitivity    = 0.6f;   // 0..1
    float maxDepthDb     = 18.0f;  // profundidade máxima de cada notch (positivo)
    float initialDepthDb = 6.0f;
    float stepDb         = 3.0f;
    float q              = 28.8f;  // ~1/20 de oitava
    int   maxFixed       = 12;
    int   maxLive        = 12;
    float releaseSec     = 20.0f;  // 0 = nunca soltar os filtros ao vivo
    bool  learnFixed     = false;  // modo "Aprender": novos filtros viram fixos
    bool  freeze         = false;  // trava: não cria nem solta filtros
    int   mode           = 0;      // 0 = Fala, 1 = Música, 2 = Coral / Ambiência
    float shiftHz        = 0.0f;   // deslocamento de frequência (0 = desligado)
    float minFreq        = 60.0f;
    float maxFreq        = 16000.0f;
    float outputGainDb   = 0.0f;
};

// Informação de cada filtro para a tela (escrita pelo áudio, lida pela GUI).
struct NotchView
{
    std::atomic<bool>  active { false };
    std::atomic<bool>  fixed  { false };
    std::atomic<float> freq   { 1000.0f };
    std::atomic<float> depth  { 0.0f };   // dB (negativo)
    std::atomic<float> q      { 28.8f };
};

class FeedbackEngine
{
public:
    static constexpr int kMaxNotches   = 40;
    static constexpr int kMaxChannels  = 8;
    static constexpr int kDisplayBins  = 256;
    static constexpr int kSubBlock     = 32;

    struct SavedNotch { float freq, depthDb, q; };

    FeedbackEngine() = default;

    //--------------------------------------------------------------------------
    void prepare (double sampleRate, int numChannels)
    {
        fs = sampleRate;
        channels = std::clamp (numChannels, 1, kMaxChannels);

        fftSize = 1;
        while (fftSize < (int) (fs / 11.0)) fftSize <<= 1;  // resolução <= ~11 Hz
        hop = fftSize / 8;                                   // ~10,7 ms a 48 kHz
        fft.init (fftSize);

        ring.assign ((size_t) fftSize, 0.0f);
        window.resize ((size_t) fftSize);
        double wsum = 0;
        for (int i = 0; i < fftSize; ++i)
        {
            window[(size_t) i] = (float) (0.5 - 0.5 * std::cos (2.0 * kPi * i / fftSize));
            wsum += window[(size_t) i];
        }
        ampScale = (float) (2.0 / wsum);
        fftBuf.assign ((size_t) fftSize, {});
        magDb.assign ((size_t) fftSize / 2 + 1, -200.0f);
        ringPos = 0;
        hopCount = 0;
        frame = 0;

        tracks.clear();
        tracks.reserve (64);

        for (auto& n : notches) n.resetState();
        for (auto& s : shifters) s.reset();
        shiftPhase = 0;

        // pontos da tela (log 20 Hz..20 kHz)
        for (int i = 0; i < kDisplayBins; ++i)
        {
            displayFreq[(size_t) i] = (float) (20.0 * std::pow (1000.0, (double) i / (kDisplayBins - 1)));
            displayDb[(size_t) i].store (-120.0f);
        }

        smoothAttack  = (float) (1.0 - std::exp (-kSubBlock / (0.015 * fs)));
        smoothRelease = (float) (1.0 - std::exp (-kSubBlock / (0.250 * fs)));
        outGain = 1.0f;

        applyPendingRestore();
        publish();
    }

    void setSettings (const Settings& s) { settings = s; }
    const Settings& getSettings() const { return settings; }

    // Comandos vindos da GUI (thread-safe)
    void requestClearLive()        { cmdClearLive.store (true); }
    void requestClearAll()         { cmdClearAll.store (true); }
    void requestRemove (int index) { cmdRemove.store (index); }

    // Restaurar filtros fixos salvos (chamado pela thread de mensagens)
    void requestRestore (const std::vector<SavedNotch>& list)
    {
        pendingCount.store (-1);
        const int n = std::min ((int) list.size(), kMaxNotches);
        for (int i = 0; i < n; ++i) pending[(size_t) i] = list[(size_t) i];
        pendingCount.store (n);
    }

    std::vector<SavedNotch> getFixedNotches() const
    {
        std::vector<SavedNotch> out;
        for (auto& v : views)
            if (v.active.load() && v.fixed.load())
                out.push_back ({ v.freq.load(), v.depth.load(), v.q.load() });
        return out;
    }

    //--------------------------------------------------------------------------
    void process (float* const* data, int numChannels, int numSamples)
    {
        numChannels = std::min (numChannels, channels);
        if (numChannels <= 0) return;

        handleCommands();
        applyPendingRestore();

        const float targetOut = (float) std::pow (10.0, settings.outputGainDb / 20.0);

        if (! settings.enabled)
        {
            // Bypass: só passa o sinal (mantém a análise na tela)
            for (int i = 0; i < numSamples; ++i)
            {
                float mono = 0;
                for (int c = 0; c < numChannels; ++c) mono += data[c][i];
                pushAnalysis (mono / (float) numChannels, false);
            }
            publish();
            return;
        }

        int pos = 0;
        while (pos < numSamples)
        {
            const int n = std::min (kSubBlock, numSamples - pos);
            updateNotchCoefficients();

            // lista de notches ativos (evita percorrer os vazios)
            int activeIdx[kMaxNotches];
            int numActive = 0;
            for (int k = 0; k < kMaxNotches; ++k)
                if (notches[(size_t) k].active) activeIdx[numActive++] = k;

            const double shiftInc = 2.0 * kPi * settings.shiftHz / fs;
            const bool doShift = settings.shiftHz > 0.05f;
            const float gStart = outGain;
            const float gStep = (targetOut - outGain) / (float) n;

            for (int i = 0; i < n; ++i)
            {
                float mono = 0;
                const double cs = std::cos (shiftPhase), sn = std::sin (shiftPhase);
                const float g = gStart + gStep * (float) (i + 1);

                for (int c = 0; c < numChannels; ++c)
                {
                    float x = data[c][pos + i];
                    for (int a = 0; a < numActive; ++a)
                    {
                        auto& nt = notches[(size_t) activeIdx[a]];
                        x = nt.state[(size_t) c].process (x, nt.coeffs);
                    }
                    mono += x;

                    if (doShift)
                    {
                        double I, Q;
                        shifters[(size_t) c].analytic (x, I, Q);
                        x = (float) (I * cs - Q * sn);
                    }
                    data[c][pos + i] = x * g;
                }

                if (doShift)
                {
                    shiftPhase += shiftInc;
                    if (shiftPhase > 2.0 * kPi) shiftPhase -= 2.0 * kPi;
                }

                pushAnalysis (mono / (float) numChannels, true);
            }
            outGain = targetOut;
            pos += n;
        }

        publish();
    }

    //--------------------------------------------------------------------------
    // Para a GUI
    NotchView& getView (int i) { return views[(size_t) i]; }
    float getDisplayFreq (int i) const { return displayFreq[(size_t) i]; }
    float getDisplayDb (int i) const { return displayDb[(size_t) i].load(); }

    std::atomic<float> lastEventFreq { 0.0f };
    std::atomic<float> lastEventDepth { 0.0f };
    std::atomic<int>   eventCounter { 0 };

    int countActive (bool fixedOnes) const
    {
        int n = 0;
        for (auto& nt : notches) if (nt.active && ! nt.releasing && nt.fixed == fixedOnes) ++n;
        return n;
    }

    double getTimeSec() const { return (double) frame * hop / fs; }

private:
    //==========================================================================
    struct Notch
    {
        bool   active = false, fixed = false, releasing = false;
        double freq = 1000, q = 28.8;
        float  targetDb = 0, currentDb = 0, appliedDb = 999;
        double appliedFreq = 0, appliedQ = 0;
        double lastHit = 0, created = 0;
        BellCoeffs coeffs;
        std::array<SvfState, kMaxChannels> state {};

        void resetState()
        {
            for (auto& s : state) s.reset();
            appliedDb = 999;
        }
    };

    struct Track
    {
        float  bin = 0;      // bin (fracionário) do pico
        int    count = 0;    // quadros consecutivos presente
        int    miss = 0;
        int    cooldown = 0;
        float  hist[12] {};
        float  rel[12] {};    // pico menos o nível dos "parceiros" harmônicos (0,5x 1,5x 2x)
        int    histLen = 0;
        float  maxOld = -200.0f; // maior nível que já saiu da janela (para separar batimento de crescimento real)
        float  lastPnpr = 0;
        bool   seen = false;
        bool   harmonic = false;

        void push (float db, float relDb)
        {
            if (histLen < 12) { hist[histLen] = db; rel[histLen] = relDb; ++histLen; }
            else
            {
                maxOld = std::max (maxOld, hist[0]);
                std::move (hist + 1, hist + 12, hist); hist[11] = db;
                std::move (rel + 1, rel + 12, rel); rel[11] = relDb;
            }
        }
    };

    //--------------------------------------------------------------------------
    void handleCommands()
    {
        if (cmdClearAll.exchange (false))
            for (auto& n : notches) startRelease (n, true);
        if (cmdClearLive.exchange (false))
            for (auto& n : notches) if (! n.fixed) startRelease (n, true);
        const int r = cmdRemove.exchange (-1);
        if (r >= 0 && r < kMaxNotches) startRelease (notches[(size_t) r], true);
    }

    void applyPendingRestore()
    {
        const int n = pendingCount.exchange (-1);
        if (n < 0) return;
        for (auto& nt : notches) if (nt.fixed) { nt = Notch(); }
        int slot = 0;
        for (int i = 0; i < n; ++i)
        {
            while (slot < kMaxNotches && notches[(size_t) slot].active) ++slot;
            if (slot >= kMaxNotches) break;
            auto& nt = notches[(size_t) slot];
            nt = Notch();
            nt.active = true;
            nt.fixed = true;
            nt.freq = pending[(size_t) i].freq;
            nt.q = std::clamp ((double) pending[(size_t) i].q, 4.0, 80.0);
            nt.targetDb = std::clamp (pending[(size_t) i].depthDb, -40.0f, 0.0f);
            nt.currentDb = 0;
        }
    }

    static void startRelease (Notch& n, bool /*fast*/)
    {
        if (! n.active) return;
        n.targetDb = 0;
        n.releasing = true;
    }

    void updateNotchCoefficients()
    {
        for (auto& n : notches)
        {
            if (! n.active) continue;
            const float coef = n.targetDb < n.currentDb ? smoothAttack : smoothRelease * (n.releasing ? 3.0f : 1.0f);
            n.currentDb += (n.targetDb - n.currentDb) * std::min (coef, 1.0f);

            if (n.releasing && n.currentDb > -0.05f)
            {
                n = Notch();
                continue;
            }

            if (std::abs (n.currentDb - n.appliedDb) > 0.01f || n.freq != n.appliedFreq || n.q != n.appliedQ)
            {
                n.coeffs.set (fs, n.freq, n.q, n.currentDb);
                n.appliedDb = n.currentDb;
                n.appliedFreq = n.freq;
                n.appliedQ = n.q;
            }
        }
    }

    //--------------------------------------------------------------------------
    inline void pushAnalysis (float x, bool allowActions)
    {
        ring[(size_t) ringPos] = x;
        ringPos = (ringPos + 1) % fftSize;
        if (++hopCount >= hop)
        {
            hopCount = 0;
            analyse (allowActions);
        }
    }

    void analyse (bool allowActions)
    {
        ++frame;
        const double now = getTimeSec();

        for (int i = 0; i < fftSize; ++i)
        {
            const int idx = (ringPos + i) % fftSize;
            fftBuf[(size_t) i] = { ring[(size_t) idx] * window[(size_t) i], 0.0f };
        }
        fft.forward (fftBuf.data());

        const int nb = fftSize / 2;
        const double binHz = fs / fftSize;
        for (int k = 0; k <= nb; ++k)
            magDb[(size_t) k] = 20.0f * std::log10 (std::abs (fftBuf[(size_t) k]) * ampScale + 1e-9f);

        updateDisplay (binHz);

        if (! allowActions) return;

        // ---------------- liberação dos filtros ao vivo ----------------
        if (! settings.freeze && settings.releaseSec > 0.0f)
        {
            for (auto& n : notches)
            {
                if (! n.active || n.fixed || n.releasing) continue;
                if (now - n.lastHit > settings.releaseSec)
                {
                    n.targetDb = std::min (0.0f, n.targetDb + 3.0f);
                    n.lastHit = now - settings.releaseSec * 0.75;
                    if (n.targetDb > -1.0f) startRelease (n, false);
                }
            }
        }

        // Mantém o número de filtros dentro dos limites escolhidos
        enforceLimits();

        if (settings.freeze) { for (auto& t : tracks) t.seen = false; return; }

        // ---------------- limiares a partir da sensibilidade ----------------
        float s = std::clamp (settings.sensitivity + (settings.learnFixed ? 0.15f : 0.0f), 0.0f, 1.0f);
        const float pnprThr   = lerp (24.0f, 9.0f, s);
        const float paprThr   = lerp (30.0f, 13.0f, s);
        const float floorDb   = lerp (-60.0f, -80.0f, s);
        int persist           = (int) std::round (lerp (26.0f, 5.0f, s));
        float maxResidual     = lerp (1.5f, 3.5f, s);
        float harmProm        = 7.0f, harmWindow = 25.0f;
        if (settings.mode == 2)
        {
            // Coral / Ambiência: muitas vozes com notas longas, sinal baixo e muito ganho.
            // Notas de coro têm harmônicos e vibrato; microfonia é um tom parado.
            persist = persist * 2;
            maxResidual *= 0.8f;
            harmProm = 4.0f; harmWindow = 45.0f;
        }
        else if (settings.mode == 1)
        {
            persist = persist * 2;
            maxResidual *= 0.7f;
            harmProm = 4.5f; harmWindow = 40.0f;
        }

        const int kMin = std::max (3, (int) (settings.minFreq / binHz));
        const int kMax = std::min (nb - 12, (int) (settings.maxFreq / binHz));

        double pAvg = 0;
        for (int k = kMin; k <= kMax; ++k)
        {
            const double a = std::pow (10.0, magDb[(size_t) k] / 10.0);
            pAvg += a;
        }
        pAvg /= std::max (1, kMax - kMin + 1);
        const float avgDb = (float) (10.0 * std::log10 (pAvg + 1e-20));

        // ---------------- candidatos (picos) ----------------
        struct Cand { float bin; float db; float pnpr; bool harm; float rel; };
        Cand cands[16];
        int numCands = 0;

        for (int k = kMin; k <= kMax; ++k)
        {
            const float m = magDb[(size_t) k];
#ifdef SENTINELA_DEBUG
            if (debugFrame && m > avgDb + 20 && m > magDb[(size_t) k - 1] && m >= magDb[(size_t) k + 1])
                std::printf ("    pico %.0f Hz %.1f dB papr=%.1f pnpr=%.1f harm=%d\n", k * binHz, m, m - avgDb, m - neighbourDb (k),
                             (int) hasHarmonics ((float) k, m, harmProm, harmWindow, nb));
#endif
            if (m < floorDb) continue;
            if (! (m > magDb[(size_t) k - 1] && m >= magDb[(size_t) k + 1]
                   && m > magDb[(size_t) k - 2] && m >= magDb[(size_t) k + 2])) continue;
            if (m - avgDb < paprThr) continue;

            const float pnpr = m - neighbourDb (k);
            if (pnpr < pnprThr) continue;

            // interpolação parabólica
            const float a = magDb[(size_t) k - 1], b = m, c = magDb[(size_t) k + 1];
            const float den = a - 2 * b + c;
            const float delta = den != 0 ? 0.5f * (a - c) / den : 0.0f;
            const float binF = (float) k + std::clamp (delta, -0.5f, 0.5f);

            // PHPR: tem série harmônica? Então provavelmente é voz/instrumento.
            // Mantemos o candidato, mas ele só dispara se estiver crescendo rápido (uivo).
            const bool harm = hasHarmonics (binF, m, harmProm, harmWindow, nb);

            Cand cd { binF, m, pnpr, harm, m - partnerLevel (binF, nb) };
            if (numCands < 16) cands[numCands++] = cd;
            else
            {
                int w = 0;
                for (int i = 1; i < 16; ++i) if (cands[i].db < cands[w].db) w = i;
                if (cands[w].db < cd.db) cands[w] = cd;
            }
        }

        // ---------------- rastreamento (persistência) ----------------
        for (auto& t : tracks) t.seen = false;
        for (int i = 0; i < numCands; ++i)
        {
            Track* best = nullptr;
            float bestD = 2.01f;
            for (auto& t : tracks)
            {
                const float d = std::abs (t.bin - cands[i].bin);
                if (! t.seen && d < bestD) { bestD = d; best = &t; }
            }
            if (best == nullptr)
            {
                if (tracks.size() >= 64) continue;
                tracks.push_back (Track());
                best = &tracks.back();
                best->bin = cands[i].bin;
            }
            best->seen = true;
            best->bin = 0.6f * best->bin + 0.4f * cands[i].bin;
            best->count++;
            best->miss = 0;
            best->lastPnpr = cands[i].pnpr;
            best->harmonic = cands[i].harm;
            best->push (cands[i].db, cands[i].rel);
        }

        for (auto& t : tracks)
        {
            if (t.cooldown > 0) --t.cooldown;
            if (! t.seen)
            {
                if (++t.miss > 2) { t.count = -1; continue; }   // marcado para remoção
                // falha pontual: conta como presente (IPMP tolera pequenas falhas)
                continue;
            }

#ifdef SENTINELA_DEBUG
            if (debugFrame) { float sl, rs; const int L = std::min (t.histLen, 10); if (L >= 2) { fitLine (t.hist + (t.histLen - L), L, sl, rs);
                std::printf ("    track %.0f Hz count=%d cd=%d slope=%.2f resid=%.2f harm=%d\n", t.bin * binHz, t.count, t.cooldown, sl, rs, (int) t.harmonic);} }
#endif
            if (t.cooldown > 0 || t.histLen < 3) continue;

            const int L = std::min (t.histLen, settings.mode == 2 ? 12 : 10);
            float slope, resid;
            fitLine (t.hist + (t.histLen - L), L, slope, resid);

            const bool steadyOrRising = ! t.harmonic && slope > -0.35f && resid < maxResidual;
            // Caminho rápido: uivo crescendo de forma linear em dB.
            // Numa nota (voz, coro, instrumento) todos os harmônicos sobem juntos no ataque;
            // na microfonia só aquela frequência sobe. Por isso, para picos com harmônicos,
            // olhamos a subida do pico RELATIVA aos parceiros harmônicos.
            float relSlope = slope, relResid = resid;
            fitLine (t.rel + (t.histLen - L), L, relSlope, relResid);
            const bool choir = settings.mode == 2;
            const int needFrames = choir ? 12 : 8;
            const float needSlope = choir ? 0.8f : 1.0f;
            const bool fastHowl = t.harmonic
                ? (t.count >= needFrames + 2 && L >= needFrames && relSlope > needSlope && slope > needSlope
                   && resid < maxResidual && t.lastPnpr > 25.0f
                   && t.hist[t.histLen - 1] > t.maxOld + 3.0f)   // está batendo recorde: não é batimento entre vozes
                : (t.count >= (choir ? 5 : 3) && slope > 1.5f && relSlope > 1.0f && resid < maxResidual * 2.0f);

            if ((t.count >= persist && steadyOrRising) || fastHowl)
            {
#ifdef SENTINELA_DEBUG
                if (dbgPath) std::printf ("  path=%s harm=%d slope=%.2f resid=%.2f count=%d pnpr=%.1f\n", fastHowl ? "fast" : "steady",
                                          (int) t.harmonic, slope, resid, t.count, t.lastPnpr);
#endif
                onFeedback (t.bin * (float) binHz, now);
                t.count = 0;
                t.histLen = 0;
                t.maxOld = -200.0f;
                t.cooldown = (int) std::round (0.16 * fs / hop);
            }
        }
        tracks.erase (std::remove_if (tracks.begin(), tracks.end(), [] (const Track& t) { return t.count < 0; }),
                      tracks.end());
    }

    float neighbourDb (int k) const
    {
        // média de potência dos bins k±4..k±10 (fora do lóbulo principal da janela Hann)
        double p = 0;
        int n = 0;
        for (int d = 4; d <= 10; ++d)
        {
            p += std::pow (10.0, magDb[(size_t) (k - d)] / 10.0);
            p += std::pow (10.0, magDb[(size_t) (k + d)] / 10.0);
            n += 2;
        }
        return (float) (10.0 * std::log10 (p / n + 1e-20));
    }

    // Maior nível entre as posições 0,5x, 1,5x e 2x do pico (parceiros harmônicos).
    float partnerLevel (float bin, int nb) const
    {
        float best = -200.0f;
        for (float m : { 0.5f, 1.5f, 2.0f })
        {
            const int hk = (int) std::round (bin * m);
            if (hk < 3 || hk > nb - 3) continue;
            for (int d = -1; d <= 1; ++d) best = std::max (best, magDb[(size_t) (hk + d)]);
        }
        return best;
    }

    // PHPR: o pico faz parte de uma série harmônica (voz/instrumento)?
    // Microfonia saturada gera só harmônicos ímpares fracos (3x), então 3x sozinho não conta.
    bool hasHarmonics (float bin, float peakDb, float promThr, float window, int nb) const
    {
        static constexpr float mults[] = { 0.5f, 1.5f, 2.0f, 3.0f };
        bool hit[4] {};
        for (int i = 0; i < 4; ++i)
        {
            const int hk = (int) std::round (bin * mults[i]);
            if (hk < 12 || hk > nb - 12) continue;
            float hm = -300;
            int hkMax = hk;
            for (int d = -1; d <= 1; ++d)
                if (magDb[(size_t) (hk + d)] > hm) { hm = magDb[(size_t) (hk + d)]; hkMax = hk + d; }
            if (peakDb - hm > window) continue;
            hit[i] = hm - neighbourDb (hkMax) > promThr;
        }
        return hit[0] || hit[1] || hit[2];
    }

    static void fitLine (const float* y, int n, float& slope, float& resid)
    {
        double sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (int i = 0; i < n; ++i) { sx += i; sy += y[i]; sxx += (double) i * i; sxy += (double) i * y[i]; }
        const double den = n * sxx - sx * sx;
        const double b = den != 0 ? (n * sxy - sx * sy) / den : 0.0;
        const double a = (sy - b * sx) / n;
        double r = 0;
        for (int i = 0; i < n; ++i) { const double e = y[i] - (a + b * i); r += e * e; }
        slope = (float) b;
        resid = (float) std::sqrt (r / n);
    }

    //--------------------------------------------------------------------------
    void onFeedback (float freqHz, double now)
    {
        // Já existe filtro perto? Aprofunda.
        int match = -1;
        double bestDist = 1e9;
        for (int k = 0; k < kMaxNotches; ++k)
        {
            auto& n = notches[(size_t) k];
            if (! n.active) continue;
            const double bwOct = 1.0 / n.q;    // ~ metade da largura de banda em oitavas (x1.44/2)
            const double tol = std::max (bwOct * 0.72, 1.6 * fs / fftSize / freqHz);
            const double d = std::abs (std::log2 (freqHz / n.freq));
            if (d < tol && d < bestDist) { bestDist = d; match = k; }
        }

        if (match >= 0)
        {
            auto& n = notches[(size_t) match];
            const bool wasReleasing = n.releasing;
            n.releasing = false;
            if (n.targetDb <= -settings.maxDepthDb + 0.01f)
            {
                // já no máximo e ainda microfona: alarga um pouco
                n.q = std::max (6.0, n.q / 1.25);
            }
            n.targetDb = wasReleasing ? std::min (n.currentDb, -settings.initialDepthDb)
                                      : std::max (-settings.maxDepthDb, n.targetDb - settings.stepDb);
            // re-centraliza suavemente
            n.freq = std::exp (0.7 * std::log (n.freq) + 0.3 * std::log ((double) freqHz));
            n.lastHit = now;
            report (n.freq, n.targetDb);
            return;
        }

        const bool asFixed = settings.learnFixed && countActive (true) < settings.maxFixed;
        if (! asFixed && settings.maxLive <= 0) return;

        int slot = -1;
        if (! asFixed && countActive (false) >= settings.maxLive)
        {
            // reutiliza o filtro ao vivo mais antigo
            double oldest = 1e18;
            for (int k = 0; k < kMaxNotches; ++k)
            {
                auto& n = notches[(size_t) k];
                if (n.active && ! n.fixed && ! n.releasing && n.lastHit < oldest) { oldest = n.lastHit; slot = k; }
            }
            if (slot >= 0) startRelease (notches[(size_t) slot], true);
            slot = -1;
        }
        for (int k = 0; k < kMaxNotches && slot < 0; ++k)
            if (! notches[(size_t) k].active) slot = k;
        if (slot < 0)
        {
            // tudo ocupado (inclusive com filtros saindo): pega um que está saindo
            for (int k = 0; k < kMaxNotches && slot < 0; ++k)
                if (notches[(size_t) k].releasing) slot = k;
            if (slot < 0) return;
        }

        auto& n = notches[(size_t) slot];
        n = Notch();
        n.active = true;
        n.fixed = asFixed;
        n.freq = freqHz;
        n.q = settings.q;
        // No modo Coral o primeiro corte é mais suave (-3 dB): se for microfonia de verdade
        // ele aprofunda em ~0,2 s; se for uma nota do coro, quase não se ouve.
        const float firstCut = (settings.mode == 2 && ! asFixed) ? 3.0f : settings.initialDepthDb;
        n.targetDb = -std::min (firstCut, settings.maxDepthDb);
        n.currentDb = 0;
        n.lastHit = now;
        n.created = now;
        report (n.freq, n.targetDb);
    }

    void enforceLimits()
    {
        auto trim = [this] (bool fixedOnes, int limit)
        {
            while (countActive (fixedOnes) > limit)
            {
                int victim = -1;
                double oldest = 1e18;
                for (int k = 0; k < kMaxNotches; ++k)
                {
                    auto& n = notches[(size_t) k];
                    if (n.active && ! n.releasing && n.fixed == fixedOnes && n.lastHit < oldest) { oldest = n.lastHit; victim = k; }
                }
                if (victim < 0) break;
                startRelease (notches[(size_t) victim], true);
            }
        };
        trim (true, settings.maxFixed);
        trim (false, settings.maxLive);
    }

    void report (double f, float depth)
    {
        lastEventFreq.store ((float) f);
        lastEventDepth.store (depth);
        eventCounter.fetch_add (1);
    }

    void updateDisplay (double binHz)
    {
        const int nb = fftSize / 2;
        for (int i = 0; i < kDisplayBins; ++i)
        {
            const double f0 = displayFreq[(size_t) i] / 1.0137, f1 = displayFreq[(size_t) i] * 1.0137;
            int k0 = (int) std::floor (f0 / binHz), k1 = (int) std::ceil (f1 / binHz);
            k0 = std::clamp (k0, 1, nb); k1 = std::clamp (k1, k0, nb);
            float m = -200;
            for (int k = k0; k <= k1; ++k) m = std::max (m, magDb[(size_t) k]);
            const float prev = displayDb[(size_t) i].load();
            displayDb[(size_t) i].store (std::max (m, prev - 1.2f));
        }
    }

    void publish()
    {
        for (int k = 0; k < kMaxNotches; ++k)
        {
            const auto& n = notches[(size_t) k];
            auto& v = views[(size_t) k];
            v.active.store (n.active && ! n.releasing);
            v.fixed.store (n.fixed);
            v.freq.store ((float) n.freq);
            v.depth.store (n.active ? (n.releasing ? n.currentDb : n.targetDb) : 0.0f);
            v.q.store ((float) n.q);
        }
    }

public:
    bool debugFrame = false; bool dbgPath = false;
private:
    static float lerp (float a, float b, float t) { return a + (b - a) * t; }

    //==========================================================================
    Settings settings;
    double fs = 48000.0;
    int channels = 2;

    Fft fft;
    int fftSize = 4096, hop = 512;
    std::vector<float> ring, window, magDb;
    std::vector<std::complex<float>> fftBuf;
    float ampScale = 1.0f;
    int ringPos = 0, hopCount = 0;
    int64_t frame = 0;

    std::vector<Track> tracks;
    std::array<Notch, kMaxNotches> notches {};
    std::array<NotchView, kMaxNotches> views {};

    std::array<FrequencyShifter, kMaxChannels> shifters {};
    double shiftPhase = 0;

    float smoothAttack = 0.1f, smoothRelease = 0.01f, outGain = 1.0f;

    std::array<float, kDisplayBins> displayFreq {};
    std::array<std::atomic<float>, kDisplayBins> displayDb {};

    std::atomic<bool> cmdClearLive { false }, cmdClearAll { false };
    std::atomic<int>  cmdRemove { -1 };

    std::array<SavedNotch, kMaxNotches> pending {};
    std::atomic<int> pendingCount { -1 };
};

} // namespace sentinela
