// Testes do motor do Sentinela, sem DAW.
// Simula voz, música e um sistema caixa+microfone em loop (microfonia de verdade).
#include "../Source/dsp/FeedbackEngine.h"

#include <cstdio>
#include <cstdlib>
#include <random>
#include <string>

using namespace sentinela;

static constexpr double FS = 48000.0;

//------------------------------------------------------------------------------
// Biquad simples (RBJ) para formantes e para a "sala"
struct Biquad
{
    double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z1 = 0, z2 = 0;
    void peaking (double f, double q, double db)
    {
        const double A = std::pow (10.0, db / 40.0), w = 2 * kPi * f / FS, al = std::sin (w) / (2 * q);
        const double a0 = 1 + al / A;
        b0 = (1 + al * A) / a0; b1 = -2 * std::cos (w) / a0; b2 = (1 - al * A) / a0;
        a1 = -2 * std::cos (w) / a0; a2 = (1 - al / A) / a0;
    }
    void bandpass (double f, double q)
    {
        const double w = 2 * kPi * f / FS, al = std::sin (w) / (2 * q), a0 = 1 + al;
        b0 = al / a0; b1 = 0; b2 = -al / a0; a1 = -2 * std::cos (w) / a0; a2 = (1 - al) / a0;
    }
    void highpass (double f, double q)
    {
        const double w = 2 * kPi * f / FS, al = std::sin (w) / (2 * q), c = std::cos (w), a0 = 1 + al;
        b0 = (1 + c) / 2 / a0; b1 = -(1 + c) / a0; b2 = b0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
    }
    void lowpass (double f, double q)
    {
        const double w = 2 * kPi * f / FS, al = std::sin (w) / (2 * q), c = std::cos (w), a0 = 1 + al;
        b0 = (1 - c) / 2 / a0; b1 = (1 - c) / a0; b2 = b0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
    }
    double tick (double x)
    {
        const double y = b0 * x + z1;
        z1 = b1 * x - a1 * y + z2;
        z2 = b2 * x - a2 * y;
        return y;
    }
    std::complex<double> response (double f) const
    {
        const auto z = std::polar (1.0, -2 * kPi * f / FS);
        return (b0 + b1 * z + b2 * z * z) / (1.0 + a1 * z + a2 * z * z);
    }
};

//------------------------------------------------------------------------------
// "Voz": trem de pulsos (f0 variando) + ruído, passando por formantes, com sílabas.
struct VoiceGen
{
    std::mt19937 rng { 1234 };
    std::normal_distribution<double> nd { 0, 1 };
    double ph = 0, f0 = 140, f0Target = 140, env = 0, sylT = 0, sylLen = 0.2;
    Biquad f1, f2, f3;
    bool voiced = true;

    VoiceGen() { newSyl(); }

    void newSyl()
    {
        std::uniform_real_distribution<double> u (0, 1);
        sylLen = 0.12 + 0.25 * u (rng);
        f0Target = 100 + 120 * u (rng);
        voiced = u (rng) > 0.2;
        f1.bandpass (300 + 500 * u (rng), 5);
        f2.bandpass (900 + 1500 * u (rng), 8);
        f3.bandpass (2400 + 800 * u (rng), 10);
        sylT = 0;
    }

    double tick()
    {
        sylT += 1 / FS;
        if (sylT > sylLen + 0.05) newSyl();
        const double target = sylT < sylLen ? 1.0 : 0.0;
        env += (target - env) * 0.002;
        f0 += (f0Target - f0) * 0.0005;
        f0 *= 1.0 + 0.0003 * std::sin (sylT * 2 * kPi * 5.5); // vibrato leve
        ph += f0 / FS;
        double src;
        if (voiced)
        {
            src = 0;
            if (ph >= 1) { ph -= 1; src = 12.0; }
            src += 0.05 * nd (rng);
        }
        else src = 0.6 * nd (rng);
        const double y = 3.0 * f1.tick (src) + 2.0 * f2.tick (src) + 1.2 * f3.tick (src);
        return 0.08 * env * y;
    }
};

// "Música": acordes com dente-de-serra (harmônicos), notas sustentadas de 0,5 a 2,5 s.
struct MusicGen
{
    std::mt19937 rng { 99 };
    double t = 0, noteLen = 1, ph[3] {}, fr[3] { 220, 277, 330 }, env = 0;

    double tick()
    {
        t += 1 / FS;
        if (t > noteLen)
        {
            std::uniform_int_distribution<int> semi (-12, 12);
            std::uniform_real_distribution<double> u (0.5, 2.5);
            const double root = 220 * std::pow (2.0, semi (rng) / 12.0);
            fr[0] = root; fr[1] = root * std::pow (2.0, 4 / 12.0); fr[2] = root * std::pow (2.0, 7 / 12.0);
            noteLen = u (rng);
            t = 0;
        }
        env = std::exp (-t * 0.8);
        double y = 0;
        for (int i = 0; i < 3; ++i)
        {
            ph[i] += fr[i] / FS;
            if (ph[i] >= 1) ph[i] -= 1;
            y += (2 * ph[i] - 1);
        }
        return 0.08 * env * y;
    }
};

// "Coro": 12 cantores (4 naipes), cada um com desafinação e vibrato próprios,
// vogais variadas (inclusive "u", quase sem harmônicos), acordes de 1,5 a 4 s.
struct ChoirGen
{
    std::mt19937 rng { 7 };
    struct Singer { double ph = 0, detune = 1, vibF = 5.5, vibD = 0.004, vibPh = 0; int part = 0; };
    Singer singers[12];
    double t = 0, len = 2, env = 0, chord[4] { 130.8, 164.8, 196.0, 261.6 };
    Biquad f1, f2, f3;
    double formantMix[3] { 1, 1, 1 };

    ChoirGen()
    {
        std::uniform_real_distribution<double> u (0, 1);
        for (int i = 0; i < 12; ++i)
        {
            auto& s = singers[i];
            s.part = i % 4;
            s.detune = std::pow (2.0, (u (rng) - 0.5) * 20.0 / 1200.0);
            s.vibF = 4.8 + 1.4 * u (rng);
            s.vibD = 0.005 + 0.007 * u (rng);   // vibrato de 8 a 20 cents
            s.vibPh = u (rng) * 6.28;
        }
        newChord();
    }

    void newChord()
    {
        std::uniform_int_distribution<int> semi (-5, 7);
        std::uniform_real_distribution<double> u (0, 1);
        const double root = 130.8 * std::pow (2.0, semi (rng) / 12.0);
        const int third = u (rng) > 0.5 ? 4 : 3;
        chord[0] = root; chord[1] = root * std::pow (2.0, (12 + third) / 12.0);
        chord[2] = root * std::pow (2.0, 19 / 12.0); chord[3] = root * 4.0;
        len = 1.5 + 2.5 * u (rng);
        const int vowel = (int) (u (rng) * 4);
        static const double F[4][3] = { { 700, 1200, 2600 }, { 400, 2000, 2700 }, { 300, 870, 2250 }, { 450, 900, 2500 } };
        f1.bandpass (F[vowel][0], 4); f2.bandpass (F[vowel][1], 6); f3.bandpass (F[vowel][2], 8);
        if (vowel == 2) { formantMix[0] = 2.5; formantMix[1] = 0.6; formantMix[2] = 0.2; } // "u": quase senoidal
        else { formantMix[0] = 1.5; formantMix[1] = 1.2; formantMix[2] = 0.8; }
        t = 0;
    }

    double tick()
    {
        t += 1 / FS;
        if (t > len) newChord();
        env = std::min (1.0, t * 4) * std::min (1.0, (len - t) * 6);
        double src = 0;
        for (auto& s : singers)
        {
            const double f = chord[s.part] * s.detune * (1 + s.vibD * std::sin (2 * kPi * s.vibF * t + s.vibPh));
            s.ph += f / FS;
            if (s.ph >= 1) { s.ph -= 1; src += 1.0; }
        }
        src -= 12.0 * 140.0 / FS; // remove DC aproximado
        const double y = formantMix[0] * f1.tick (src) + formantMix[1] * f2.tick (src) + formantMix[2] * f3.tick (src);
        return 0.35 * env * y;
    }
};

//------------------------------------------------------------------------------
static Settings defaultSettings()
{
    Settings s;
    s.sensitivity = 0.6f;
    s.maxDepthDb = 18;
    s.q = 28.8f;
    s.releaseSec = 0; // não solta durante o teste
    return s;
}

template <typename Gen>
static int falsePositiveTest (const char* name, Gen& gen, int mode, double seconds)
{
    FeedbackEngine eng;
    auto s = defaultSettings();
    s.mode = mode;
    eng.setSettings (s);
    eng.prepare (FS, 1);
    const int block = 256;
    std::vector<float> buf (block);
    const int blocks = (int) (seconds * FS / block);
    for (int b = 0; b < blocks; ++b)
    {
        for (auto& x : buf) x = (float) gen.tick();
        float* ch[1] = { buf.data() };
        eng.process (ch, 1, block);
    }
    const int n = eng.eventCounter.load();
    std::printf ("[%s] %.0f s sem loop: %d disparos falsos, filtros ativos=%d\n", name, seconds, n,
                 eng.countActive (false) + eng.countActive (true));
    return n;
}

//------------------------------------------------------------------------------
// Sala: atraso + reflexões + ressonâncias (tudo com atraso >= 9 ms, então dá para
// calcular o retorno de um bloco de 64 amostras antes de processar).
struct Room
{
    std::vector<double> line;
    int64_t size = 0;
    int nTaps = 4;
    int taps[8] { (int) (0.009 * FS), (int) (0.0137 * FS), (int) (0.0213 * FS), (int) (0.0311 * FS) };
    double gains[8] { 1.0, 0.55, -0.4, 0.3 };
    Biquad r1, r2, r3, hp, lp;
    double g = 1.0;

    // ambience = microfone de ambiência/coro: longe do PA, muitas reflexões da igreja/salão
    explicit Room (bool ambience = false)
    {
        size = (int64_t) FS;
        line.assign ((size_t) size, 0.0);
        if (ambience)
        {
            nTaps = 8;
            const double d[8] = { 0.024, 0.031, 0.038, 0.047, 0.055, 0.068, 0.081, 0.097 };
            const double a[8] = { 1.0, 0.8, -0.7, 0.65, -0.55, 0.5, 0.4, -0.35 };
            for (int i = 0; i < 8; ++i) { taps[i] = (int) (d[i] * FS); gains[i] = a[i]; }
            r1.peaking (1650, 6, 7);
            r2.peaking (420, 4, 6);
            r3.peaking (3300, 8, 5);
        }
        else
        {
            r1.peaking (2350, 7, 9);
            r2.peaking (780, 5, 6);
            r3.peaking (4900, 9, 5);
        }
        hp.highpass (120, 0.7);
        lp.lowpass (11000, 0.7);   // caixa/microfone perdem agudos
    }

    double feedback (int64_t t)
    {
        double y = 0;
        for (int i = 0; i < nTaps; ++i)
            y += gains[i] * line[(size_t) (((t - taps[i]) % size + size) % size)];
        y = lp.tick (hp.tick (r3.tick (r2.tick (r1.tick (y)))));
        return g * y;
    }

    void write (int64_t t, double out) { line[(size_t) (t % size)] = out; }

    double peakLoopGainDb() const
    {
        double best = -1e9;
        for (double f = 20; f < 23900; f *= 1.0005)
        {
            std::complex<double> h = 0;
            for (int i = 0; i < nTaps; ++i) h += gains[i] * std::polar (1.0, -2 * kPi * f * taps[i] / FS);
            h *= r1.response (f) * r2.response (f) * r3.response (f) * hp.response (f) * lp.response (f);
            best = std::max (best, 20 * std::log10 (std::abs (h)));
        }
        return best;
    }
};

struct LoopResult { double howlAtDb; int notches; int events; };

// Sobe o ganho do sistema de -6 dB até +14 dB (relativo ao ponto de microfonia) em 'seconds'.
// Retorna o ganho onde a microfonia "estourou" (saída 15 dB acima do normal por 300 ms).
static LoopResult rampTest (bool useEngine, float shiftHz, bool music, double seconds, bool verbose,
                            float sens = 0.6f)
{
    Room room;
    const double critical = room.peakLoopGainDb();
    FeedbackEngine eng;
    auto s = defaultSettings();
    s.sensitivity = sens;
    s.shiftHz = shiftHz;
    s.mode = music ? 1 : 0;
    s.maxLive = 16;
    s.maxDepthDb = 24;
    eng.setSettings (s);
    eng.prepare (FS, 1);

    VoiceGen voice;
    MusicGen mus;
    const int block = 64;
    std::vector<float> buf (block);
    std::vector<double> src (block);
    double srcPow = 1e-6, outPow = 1e-6;
    const double a = 1.0 / (0.5 * FS);
    int overCount = 0;
    LoopResult res { 99.0, 0, 0 };
    const int blocks = (int) (seconds * FS / block);
    int64_t t0 = 0;

    for (int b = 0; b < blocks; ++b, t0 += block)
    {
        const double t = (double) t0 / FS;
        const double relDb = -6.0 + 20.0 * t / seconds;
        room.g = std::pow (10.0, (relDb - critical) / 20.0);
        // ganho da sala sobe -> o "normal" esperado da saída também sobe um pouco; usamos a fonte como referência

        for (int i = 0; i < block; ++i)
        {
            src[(size_t) i] = music ? mus.tick() : voice.tick();
            buf[(size_t) i] = (float) (src[(size_t) i] + room.feedback (t0 + i));
        }

        float* ch[1] = { buf.data() };
        if (useEngine) eng.process (ch, 1, block);

        for (int i = 0; i < block; ++i)
        {
            const double out = std::tanh ((double) buf[(size_t) i]);  // amplificador satura
            room.write (t0 + i, out);
            outPow += a * (out * out - outPow);
            srcPow += a * (src[(size_t) i] * src[(size_t) i] - srcPow);
        }

        const double ratioDb = 10 * std::log10 (outPow / srcPow);
        if (t > 1.0 && ratioDb > 15) ++overCount; else overCount = 0;
        if (overCount * block > 0.3 * FS && res.howlAtDb > 98)
        {
            res.howlAtDb = relDb;
            if (! verbose) break;
        }
    }
    res.events = eng.eventCounter.load();
    res.notches = eng.countActive (false) + eng.countActive (true);
    if (verbose)
        for (int k = 0; k < FeedbackEngine::kMaxNotches; ++k)
        {
            auto& v = eng.getView (k);
            if (v.active.load()) std::printf ("   notch %7.1f Hz  %5.1f dB  Q=%.1f\n", v.freq.load(), v.depth.load(), v.q.load());
        }
    return res;
}

// Ganho fixo: o sistema fica estável? Retorna (saída/fonte) em dB nos últimos 5 s.
static double fixedGainTest (bool useEngine, double relDb, float shiftHz, int source, int mode, bool ambience,
                             double seconds, int* notchesOut = nullptr)
{
    Room room (ambience);
    room.g = std::pow (10.0, (relDb - room.peakLoopGainDb()) / 20.0);
    FeedbackEngine eng;
    auto s = defaultSettings();
    s.shiftHz = shiftHz;
    s.mode = mode;
    s.maxLive = 24;
    s.maxDepthDb = 24;
    eng.setSettings (s);
    eng.prepare (FS, 1);
    VoiceGen voice;
    MusicGen mus;
    ChoirGen choir;
    const int block = 64;
    std::vector<float> buf (block);
    std::vector<double> src (block);
    double so = 0, ss = 0;
    int64_t t0 = 0;
    const int blocks = (int) (seconds * FS / block);
    for (int b = 0; b < blocks; ++b, t0 += block)
    {
        for (int i = 0; i < block; ++i)
        {
            src[(size_t) i] = source == 2 ? choir.tick() : source == 1 ? mus.tick() : voice.tick();
            buf[(size_t) i] = (float) (src[(size_t) i] + room.feedback (t0 + i));
        }
        float* ch[1] = { buf.data() };
        if (useEngine) eng.process (ch, 1, block);
        for (int i = 0; i < block; ++i)
        {
            const double out = std::tanh ((double) buf[(size_t) i]);
            room.write (t0 + i, out);
            if (t0 > (seconds - 5) * FS) { so += out * out; ss += src[(size_t) i] * src[(size_t) i]; }
        }
    }
    if (notchesOut) *notchesOut = eng.countActive (false) + eng.countActive (true);
    return 10 * std::log10 ((so + 1e-12) / (ss + 1e-12));
}

//------------------------------------------------------------------------------
static double goertzelDb (const std::vector<float>& x, double f)
{
    const double w = 2 * kPi * f / FS, c = 2 * std::cos (w);
    double s1 = 0, s2 = 0;
    for (float v : x) { const double s0 = v + c * s1 - s2; s2 = s1; s1 = s0; }
    const double p = s1 * s1 + s2 * s2 - c * s1 * s2;
    return 10 * std::log10 (p + 1e-20);
}

static bool shifterTest()
{
    FeedbackEngine eng;
    auto s = defaultSettings();
    s.shiftHz = 5.0f;
    eng.setSettings (s);
    eng.prepare (FS, 1);
    bool ok = true;
    for (double f : { 200.0, 1000.0, 5000.0 })
    {
        std::vector<float> x ((size_t) FS);
        for (size_t i = 0; i < x.size(); ++i) x[i] = 0.25f * (float) std::sin (2 * kPi * f * i / FS);
        // processa em blocos
        for (size_t p = 0; p < x.size(); p += 512)
        {
            float* ch[1] = { x.data() + p };
            eng.process (ch, 1, (int) std::min<size_t> (512, x.size() - p));
        }
        const double up = goertzelDb (x, f + 5), dn = goertzelDb (x, f - 5);
        std::printf ("[deslocador] %.0f Hz -> +5 Hz: imagem %.1f dB abaixo\n", f, up - dn);
        ok = ok && std::abs (up - dn) > 25;
    }
    return ok;
}

int main()
{
    int fails = 0;
    auto check = [&] (bool c, const char* what) { std::printf ("  %s %s\n", c ? "OK  " : "FALHOU", what); if (! c) ++fails; };

    check (shifterTest(), "deslocador de frequência");

    { VoiceGen v; check (falsePositiveTest ("voz", v, 0, 60) <= 1, "voz sem microfonia nao cria filtros"); }
    { MusicGen m; check (falsePositiveTest ("musica/modo musica", m, 1, 60) <= 2, "musica sem microfonia (modo musica)"); }
    { MusicGen m; falsePositiveTest ("musica/modo fala", m, 0, 60); }
    { ChoirGen c; check (falsePositiveTest ("coro/modo coral", c, 2, 120) <= 8, "coro sem microfonia (modo coral): poucos cortes leves de -3 dB"); }
    { ChoirGen c; falsePositiveTest ("coro/modo musica", c, 1, 120); }
    { ChoirGen c; falsePositiveTest ("coro/modo fala", c, 0, 120); }

    const double dur = 60;
    auto on   = rampTest (true, 0, false, dur, true);
    std::printf ("[rampa voz] com plugin: estourou em %+.1f dB (%d filtros, %d acoes)\n", on.howlAtDb, on.notches, on.events);

    // Estabilidade com ganho fixo acima do ponto de microfonia (0 dB = limite sem plugin)
    auto table = [&] (const char* name, bool eng, float shift, int source, int mode = -1, bool amb = false)
    {
        std::printf ("[%s]", name);
        double maxStable = -99;
        bool allStable = true;
        for (double g = 0.0; g <= 13.6; g += 1.5)
        {
            int nn = 0;
            const double r = fixedGainTest (eng, g, shift, source, mode < 0 ? source : mode, amb, 25, &nn);
            const bool stable = r < 8.0;
            std::printf (" %+.1f:%s", g, stable ? "ok" : "XX");
            if (stable && allStable) maxStable = g;
            allStable = allStable && stable;
            if (! allStable) break;
        }
        std::printf ("\n   -> estavel ate %+.1f dB acima do ponto de microfonia\n", maxStable);
        return maxStable;
    };
    const double v0 = table ("voz sem plugin   ", false, 0, 0);
    const double v1 = table ("voz com plugin   ", true, 0, 0);
    const double v2 = table ("voz plugin+shift4", true, 4, 0);
    const double m0 = table ("musica sem plugin", false, 0, 1);
    const double m1 = table ("musica com plugin", true, 0, 1);
    const double c0 = table ("coro ambiencia sem plugin ", false, 0, 2, 2, true);
    const double c1 = table ("coro ambiencia modo coral ", true, 0, 2, 2, true);
    const double c2 = table ("coro ambiencia modo musica", true, 0, 2, 1, true);

    std::printf ("GANHO EXTRA ANTES DA MICROFONIA: voz %+.1f dB | voz+deslocador %+.1f dB | musica %+.1f dB\n",
                 v1 - v0, v2 - v0, m1 - m0);
    check (v0 <= 4.5, "sem plugin microfona logo acima do limite (simulacao valida)");
    check (v1 - v0 >= 4.5, "plugin da pelo menos +4,5 dB de ganho antes da microfonia (voz)");
    check (v2 >= v1, "deslocador nao piora");
    check (m1 - m0 >= 4.5, "plugin da pelo menos +4,5 dB (musica)");
    std::printf ("CORO (microfone de ambiencia): modo coral %+.1f dB | modo musica %+.1f dB\n", c1 - c0, c2 - c0);
    check (c1 - c0 >= 4.5, "plugin da pelo menos +4,5 dB no microfone de coro/ambiencia");

    std::printf (fails ? "\n%d teste(s) falharam\n" : "\nTodos os testes passaram\n", fails);
    return fails ? 1 : 0;
}
