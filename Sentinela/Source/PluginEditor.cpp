#include "PluginEditor.h"

namespace colours
{
    const juce::Colour bg       { 0xff12151a };
    const juce::Colour panel    { 0xff1b2028 };
    const juce::Colour grid     { 0xff2a313c };
    const juce::Colour text     { 0xffd8dee9 };
    const juce::Colour dim      { 0xff8892a0 };
    const juce::Colour accent   { 0xff2ec4b6 };  // verde-água
    const juce::Colour live     { 0xffff9f1c };  // laranja: filtros ao vivo
    const juce::Colour fixed    { 0xff4ea8ff };  // azul: filtros fixos
    const juce::Colour danger   { 0xffe63946 };
}

static juce::String T (const char* utf8) { return juce::String::fromUTF8 (utf8); }

static juce::String freqText (float f)
{
    return f >= 1000.0f ? juce::String (f / 1000.0f, f >= 10000.0f ? 1 : 2) + " kHz" : juce::String (juce::roundToInt (f)) + " Hz";
}

//==============================================================================
SentinelaLook::SentinelaLook()
{
    setColour (juce::Slider::textBoxTextColourId, colours::text);
    setColour (juce::Slider::textBoxOutlineColourId, juce::Colours::transparentBlack);
    setColour (juce::Slider::textBoxBackgroundColourId, juce::Colours::transparentBlack);
    setColour (juce::Label::outlineColourId, juce::Colours::transparentBlack);
    setColour (juce::TextEditor::outlineColourId, juce::Colours::transparentBlack);
    setColour (juce::Slider::rotarySliderFillColourId, colours::accent);
    setColour (juce::Label::textColourId, colours::text);
    setColour (juce::ComboBox::backgroundColourId, colours::panel.brighter (0.08f));
    setColour (juce::ComboBox::outlineColourId, colours::grid);
    setColour (juce::ComboBox::textColourId, colours::text);
    setColour (juce::PopupMenu::backgroundColourId, colours::panel);
    setColour (juce::PopupMenu::highlightedBackgroundColourId, colours::accent.withAlpha (0.4f));
    setColour (juce::TextButton::buttonColourId, colours::panel.brighter (0.1f));
    setColour (juce::TextButton::textColourOffId, colours::text);
    setColour (juce::ToggleButton::textColourId, colours::text);
}

void SentinelaLook::drawRotarySlider (juce::Graphics& g, int x, int y, int w, int h, float pos, float start, float end, juce::Slider& s)
{
    const auto r = juce::Rectangle<float> ((float) x, (float) y, (float) w, (float) h).reduced (6.0f);
    const float radius = juce::jmin (r.getWidth(), r.getHeight()) * 0.5f;
    const auto c = r.getCentre();
    const float angle = start + pos * (end - start);
    const float thick = 4.0f;

    juce::Path track;
    track.addCentredArc (c.x, c.y, radius - thick, radius - thick, 0, start, end, true);
    g.setColour (colours::grid);
    g.strokePath (track, juce::PathStrokeType (thick, juce::PathStrokeType::curved, juce::PathStrokeType::rounded));

    juce::Path val;
    val.addCentredArc (c.x, c.y, radius - thick, radius - thick, 0, start, angle, true);
    g.setColour (s.isEnabled() ? colours::accent : colours::dim);
    g.strokePath (val, juce::PathStrokeType (thick, juce::PathStrokeType::curved, juce::PathStrokeType::rounded));

    g.setColour (colours::panel.brighter (0.15f));
    g.fillEllipse (juce::Rectangle<float> (radius * 1.25f, radius * 1.25f).withCentre (c));
    juce::Path ptr;
    ptr.addRoundedRectangle (-1.5f, -radius * 0.62f, 3.0f, radius * 0.35f, 1.5f);
    g.setColour (colours::text);
    g.fillPath (ptr, juce::AffineTransform::rotation (angle).translated (c));
}

void SentinelaLook::drawToggleButton (juce::Graphics& g, juce::ToggleButton& b, bool highlighted, bool)
{
    auto r = b.getLocalBounds().toFloat().reduced (2.0f);
    const bool on = b.getToggleState();
    juce::Colour col = on ? colours::accent : colours::panel.brighter (0.1f);
    if (b.getButtonText().startsWith ("Aprender") && on) col = colours::fixed;
    if (b.getButtonText().startsWith ("Travar") && on) col = colours::live;
    g.setColour (highlighted ? col.brighter (0.1f) : col);
    g.fillRoundedRectangle (r, 6.0f);
    g.setColour (on ? juce::Colours::black : colours::text);
    g.setFont (juce::FontOptions (14.0f, juce::Font::bold));
    g.drawFittedText (b.getButtonText(), r.toNearestInt(), juce::Justification::centred, 1);
}

//==============================================================================
static constexpr float kMinF = 20.0f, kMaxF = 20000.0f;
static constexpr float kTopDb = 0.0f, kBotDb = -96.0f;
static constexpr float kEqTop = 3.0f, kEqBot = -33.0f;

float SpectrumView::freqToX (float f) const
{
    return (float) getWidth() * std::log (f / kMinF) / std::log (kMaxF / kMinF);
}
float SpectrumView::xToFreq (float x) const
{
    return kMinF * std::pow (kMaxF / kMinF, x / (float) getWidth());
}
float SpectrumView::dbToY (float db) const
{
    return juce::jmap (juce::jlimit (kBotDb, kTopDb, db), kTopDb, kBotDb, 0.0f, (float) getHeight());
}
float SpectrumView::eqToY (float db) const
{
    return juce::jmap (juce::jlimit (kEqBot, kEqTop, db), kEqTop, kEqBot, 0.0f, (float) getHeight() - 24.0f);
}

int SpectrumView::notchAt (juce::Point<float> p) const
{
    int best = -1;
    float bestD = 12.0f;
    for (int k = 0; k < sentinela::FeedbackEngine::kMaxNotches; ++k)
    {
        auto& v = proc.engine.getView (k);
        if (! v.active.load()) continue;
        const float x = freqToX (v.freq.load());
        const float y = eqToY (v.depth.load());
        const float d = juce::jmin (std::abs (p.x - x) + std::abs (p.y - y) * 0.3f, std::abs (p.x - x) + (p.y > getHeight() - 26 ? 0.0f : 99.0f));
        if (d < bestD) { bestD = d; best = k; }
    }
    return best;
}

void SpectrumView::mouseDown (const juce::MouseEvent& e)
{
    const int k = notchAt (e.position);
    if (k >= 0) proc.engine.requestRemove (k);
}

void SpectrumView::mouseMove (const juce::MouseEvent& e)
{
    hover = notchAt (e.position);
    setMouseCursor (hover >= 0 ? juce::MouseCursor::PointingHandCursor : juce::MouseCursor::NormalCursor);
}

void SpectrumView::paint (juce::Graphics& g)
{
    const float w = (float) getWidth(), h = (float) getHeight();
    g.setColour (colours::panel);
    g.fillRoundedRectangle (getLocalBounds().toFloat(), 8.0f);

    // grade
    g.setFont (juce::FontOptions (11.0f));
    for (float f : { 50.f, 100.f, 200.f, 500.f, 1000.f, 2000.f, 5000.f, 10000.f })
    {
        const float x = freqToX (f);
        g.setColour (colours::grid);
        g.drawVerticalLine ((int) x, 0, h);
        g.setColour (colours::dim);
        g.drawText (freqText (f), (int) x + 3, (int) h - 16, 60, 14, juce::Justification::left);
    }
    for (float db : { 0.f, -6.f, -12.f, -18.f, -24.f, -30.f })
    {
        const float y = eqToY (db);
        g.setColour (colours::grid.withAlpha (db == 0.f ? 1.0f : 0.5f));
        g.drawHorizontalLine ((int) y, 0, w);
        g.setColour (colours::dim);
        g.drawText (juce::String ((int) db) + " dB", (int) w - 48, (int) y - 13, 44, 12, juce::Justification::right);
    }

    // espectro
    juce::Path spec;
    const int n = sentinela::FeedbackEngine::kDisplayBins;
    for (int i = 0; i < n; ++i)
    {
        const float x = freqToX (proc.engine.getDisplayFreq (i));
        const float y = dbToY (proc.engine.getDisplayDb (i));
        if (i == 0) spec.startNewSubPath (x, y); else spec.lineTo (x, y);
    }
    juce::Path fill (spec);
    fill.lineTo (w, h); fill.lineTo (0, h); fill.closeSubPath();
    g.setGradientFill (juce::ColourGradient (colours::accent.withAlpha (0.35f), 0, 0, colours::accent.withAlpha (0.03f), 0, h, false));
    g.fillPath (fill);
    g.setColour (colours::accent.withAlpha (0.9f));
    g.strokePath (spec, juce::PathStrokeType (1.4f));

    // curva total dos filtros
    struct N { float f, d, q; bool fixed; int idx; };
    std::vector<N> list;
    for (int k = 0; k < sentinela::FeedbackEngine::kMaxNotches; ++k)
    {
        auto& v = proc.engine.getView (k);
        if (v.active.load()) list.push_back ({ v.freq.load(), v.depth.load(), v.q.load(), v.fixed.load(), k });
    }

    juce::Path eq;
    for (int px = 0; px <= (int) w; px += 1)
    {
        const double f = xToFreq ((float) px);
        double sum = 0;
        for (auto& nn : list) sum += sentinela::BellCoeffs::magnitudeDb (f, nn.f, nn.q, nn.d);
        const float y = eqToY ((float) sum);
        if (px == 0) eq.startNewSubPath ((float) px, y); else eq.lineTo ((float) px, y);
    }
    g.setColour (juce::Colours::white.withAlpha (0.85f));
    g.strokePath (eq, juce::PathStrokeType (1.6f));

    // marcadores
    for (auto& nn : list)
    {
        const float x = freqToX (nn.f), y = eqToY (nn.d);
        const auto col = nn.fixed ? colours::fixed : colours::live;
        const bool hov = nn.idx == hover;
        g.setColour (col.withAlpha (hov ? 1.0f : 0.85f));
        g.fillEllipse (x - 5, y - 5, 10, 10);
        if (hov)
        {
            g.setColour (colours::danger);
            g.drawEllipse (x - 8, y - 8, 16, 16, 2.0f);
            g.setFont (juce::FontOptions (12.0f, juce::Font::bold));
            g.setColour (colours::text);
            g.drawText (freqText (nn.f) + "  " + juce::String (nn.d, 1) + " dB  (clique para remover)",
                        juce::Rectangle<float> (x - 150, y + 10, 300, 16).toNearestInt(), juce::Justification::centred);
        }
        else
        {
            g.setFont (juce::FontOptions (10.0f));
            g.setColour (col);
            g.drawText (freqText (nn.f), juce::Rectangle<float> (x - 30, y + 7, 60, 12).toNearestInt(), juce::Justification::centred);
        }
    }

    // legenda
    g.setFont (juce::FontOptions (12.0f));
    g.setColour (colours::fixed);
    g.fillEllipse (12, 10, 9, 9);
    g.setColour (colours::text);
    g.drawText ("Fixo", 26, 7, 60, 15, juce::Justification::left);
    g.setColour (colours::live);
    g.fillEllipse (72, 10, 9, 9);
    g.setColour (colours::text);
    g.drawText ("Ao vivo", 86, 7, 80, 15, juce::Justification::left);
}

//==============================================================================
Knob::Knob (juce::AudioProcessorValueTreeState& s, const juce::String& id, const juce::String& title)
{
    label.setText (title, juce::dontSendNotification);
    label.setJustificationType (juce::Justification::centred);
    label.setFont (juce::FontOptions (13.0f, juce::Font::bold));
    slider.setTextBoxStyle (juce::Slider::TextBoxBelow, false, 90, 18);
    slider.setColour (juce::Slider::textBoxOutlineColourId, juce::Colours::transparentBlack);
    addAndMakeVisible (label);
    addAndMakeVisible (slider);
    att = std::make_unique<juce::AudioProcessorValueTreeState::SliderAttachment> (s, id, slider);
}

void Knob::resized()
{
    auto r = getLocalBounds();
    label.setBounds (r.removeFromTop (18));
    slider.setBounds (r);
}

//==============================================================================
SentinelaEditor::SentinelaEditor (SentinelaProcessor& p)
    : AudioProcessorEditor (&p), proc (p), spectrum (p),
      sens (p.apvts, ids::sens, "Sensibilidade"),
      prof (p.apvts, ids::profMax, T ("Corte máximo")),
      fixos (p.apvts, ids::fixos, "Filtros fixos"),
      vivo (p.apvts, ids::aoVivo, "Filtros ao vivo"),
      liberar (p.apvts, ids::liberar, T ("Soltar após")),
      desloc (p.apvts, ids::desloc, "Deslocador"),
      corte (p.apvts, ids::corteMin, T ("Freq. mínima")),
      saida (p.apvts, ids::saida, T ("Saída"))
{
    setLookAndFeel (&look);
    addAndMakeVisible (spectrum);
    for (auto* k : { &sens, &prof, &fixos, &vivo, &liberar, &desloc, &corte, &saida })
        addAndMakeVisible (k);

    largura.addItemList (p.apvts.getParameter (ids::largura)->getAllValueStrings(), 1);
    modo.addItemList (p.apvts.getParameter (ids::modo)->getAllValueStrings(), 1);
    largAtt = std::make_unique<juce::AudioProcessorValueTreeState::ComboBoxAttachment> (p.apvts, ids::largura, largura);
    modoAtt = std::make_unique<juce::AudioProcessorValueTreeState::ComboBoxAttachment> (p.apvts, ids::modo, modo);
    larguraLabel.setText ("Largura do filtro", juce::dontSendNotification);
    modoLabel.setText ("Modo", juce::dontSendNotification);
    for (auto* l : { &larguraLabel, &modoLabel })
    {
        l->setFont (juce::FontOptions (13.0f, juce::Font::bold));
        addAndMakeVisible (l);
    }
    addAndMakeVisible (largura);
    addAndMakeVisible (modo);

    ligAtt  = std::make_unique<juce::AudioProcessorValueTreeState::ButtonAttachment> (p.apvts, ids::ligado, ligado);
    aprAtt  = std::make_unique<juce::AudioProcessorValueTreeState::ButtonAttachment> (p.apvts, ids::aprender, aprender);
    travAtt = std::make_unique<juce::AudioProcessorValueTreeState::ButtonAttachment> (p.apvts, ids::travar, travar);
    for (auto* b : { &ligado, &aprender, &travar }) addAndMakeVisible (b);

    aprender.setTooltip ("Antes do show: ligue, suba o volume devagar e o plugin cria filtros fixos para a sala.");
    travar.setTooltip ("Congela os filtros: nada novo entra e nada sai.");
    limparVivo.onClick = [this] { proc.engine.requestClearLive(); };
    limparTudo.onClick = [this] { proc.engine.requestClearAll(); };
    addAndMakeVisible (limparVivo);
    addAndMakeVisible (limparTudo);

    setResizable (true, true);
    setResizeLimits (900, 560, 1800, 1100);
    setSize (1040, 620);
    startTimerHz (30);
}

SentinelaEditor::~SentinelaEditor()
{
    setLookAndFeel (nullptr);
}

void SentinelaEditor::timerCallback()
{
    const int ev = proc.engine.eventCounter.load();
    const double now = juce::Time::getMillisecondCounterHiRes() * 0.001;
    if (ev != lastEvent)
    {
        lastEvent = ev;
        lastEventTime = now;
        status = "Microfonia em " + freqText (proc.engine.lastEventFreq.load()) + "  ->  corte de "
                 + juce::String (std::abs (proc.engine.lastEventDepth.load()), 1) + " dB";
    }
    else if (now - lastEventTime > 6.0)
    {
        const bool on = proc.apvts.getRawParameterValue (ids::ligado)->load() > 0.5f;
        const bool frozen = proc.apvts.getRawParameterValue (ids::travar)->load() > 0.5f;
        status = on ? (frozen ? "Filtros travados" : "Vigiando... tudo limpo") : "Desligado (bypass)";
    }

    int nFixed = 0, nLive = 0;
    for (int k = 0; k < sentinela::FeedbackEngine::kMaxNotches; ++k)
    {
        auto& v = proc.engine.getView (k);
        if (v.active.load()) (v.fixed.load() ? nFixed : nLive)++;
    }
    counts = "Fixos: " + juce::String (nFixed) + "/" + juce::String ((int) proc.apvts.getRawParameterValue (ids::fixos)->load())
             + "     Ao vivo: " + juce::String (nLive) + "/" + juce::String ((int) proc.apvts.getRawParameterValue (ids::aoVivo)->load())
             + T ("     Latência: 0 ms");
    repaint();
}

void SentinelaEditor::paint (juce::Graphics& g)
{
    g.fillAll (colours::bg);
    auto r = getLocalBounds().reduced (14);
    auto head = r.removeFromTop (44);

    g.setColour (colours::accent);
    g.setFont (juce::FontOptions (26.0f, juce::Font::bold));
    g.drawText ("SENTINELA", head.removeFromLeft (170), juce::Justification::centredLeft);
    g.setColour (colours::dim);
    g.setFont (juce::FontOptions (14.0f));
    g.drawText (T ("Supressor automático de microfonia"), head.removeFromLeft (280), juce::Justification::centredLeft);

    head.removeFromRight (110);
    const bool recent = juce::Time::getMillisecondCounterHiRes() * 0.001 - lastEventTime < 2.0;
    g.setColour (recent ? colours::live : colours::text);
    g.setFont (juce::FontOptions (16.0f, juce::Font::bold));
    g.drawText (status, head, juce::Justification::centredRight);

    g.setColour (colours::dim);
    g.setFont (juce::FontOptions (13.0f));
    g.drawText (counts, getLocalBounds().reduced (16, 8).removeFromBottom (18), juce::Justification::centredLeft);
    g.drawText (T ("Clique num ponto do gráfico para remover o filtro"), getLocalBounds().reduced (16, 8).removeFromBottom (18),
                juce::Justification::centredRight);
}

void SentinelaEditor::resized()
{
    auto r = getLocalBounds().reduced (14);
    auto head = r.removeFromTop (44);
    ligado.setBounds (head.removeFromRight (100).reduced (0, 6));
    r.removeFromBottom (22);

    auto controls = r.removeFromBottom (200);
    r.removeFromBottom (10);
    spectrum.setBounds (r);

    auto row1 = controls.removeFromTop (115);
    const int kw = row1.getWidth() / 8;
    for (auto* k : { &sens, &prof, &fixos, &vivo, &liberar, &desloc, &corte, &saida })
        k->setBounds (row1.removeFromLeft (kw).reduced (4, 0));

    controls.removeFromTop (12);
    auto row2 = controls.removeFromTop (60);
    auto col = [&] (int wdt) { return row2.removeFromLeft (wdt).reduced (5, 0); };

    auto c1 = col (230);
    larguraLabel.setBounds (c1.removeFromTop (20));
    largura.setBounds (c1.removeFromTop (30));
    auto c2 = col (140);
    modoLabel.setBounds (c2.removeFromTop (20));
    modo.setBounds (c2.removeFromTop (30));

    row2.removeFromLeft (10);
    auto btnArea = row2.withTrimmedTop (20).withHeight (32);
    const int bw = btnArea.getWidth() / 4;
    aprender.setBounds (btnArea.removeFromLeft (bw).reduced (5, 0));
    travar.setBounds (btnArea.removeFromLeft (bw).reduced (5, 0));
    limparVivo.setBounds (btnArea.removeFromLeft (bw).reduced (5, 0));
    limparTudo.setBounds (btnArea.removeFromLeft (bw).reduced (5, 0));
}
