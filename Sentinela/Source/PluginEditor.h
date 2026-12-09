#pragma once

#include <juce_audio_processors/juce_audio_processors.h>
#include "PluginProcessor.h"

class SentinelaLook : public juce::LookAndFeel_V4
{
public:
    SentinelaLook();
    void drawRotarySlider (juce::Graphics&, int x, int y, int w, int h, float pos, float start, float end, juce::Slider&) override;
    void drawToggleButton (juce::Graphics&, juce::ToggleButton&, bool highlighted, bool down) override;
};

//==============================================================================
class SpectrumView : public juce::Component
{
public:
    explicit SpectrumView (SentinelaProcessor& p) : proc (p) {}
    void paint (juce::Graphics&) override;
    void mouseDown (const juce::MouseEvent&) override;
    void mouseMove (const juce::MouseEvent&) override;
    void mouseExit (const juce::MouseEvent&) override { hover = -1; }

private:
    float freqToX (float f) const;
    float xToFreq (float x) const;
    float dbToY (float db) const;
    float eqToY (float db) const;
    int notchAt (juce::Point<float> p) const;

    SentinelaProcessor& proc;
    int hover = -1;
};

//==============================================================================
class Knob : public juce::Component
{
public:
    Knob (juce::AudioProcessorValueTreeState& s, const juce::String& id, const juce::String& title);
    void resized() override;
    juce::Slider slider { juce::Slider::RotaryHorizontalVerticalDrag, juce::Slider::TextBoxBelow };
    juce::Label label;
    std::unique_ptr<juce::AudioProcessorValueTreeState::SliderAttachment> att;
};

class SentinelaEditor : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    explicit SentinelaEditor (SentinelaProcessor&);
    ~SentinelaEditor() override;
    void paint (juce::Graphics&) override;
    void resized() override;

private:
    void timerCallback() override;

    SentinelaProcessor& proc;
    SentinelaLook look;
    SpectrumView spectrum;

    Knob sens, prof, fixos, vivo, liberar, desloc, corte, saida;
    juce::ComboBox largura, modo;
    juce::Label larguraLabel, modoLabel;
    std::unique_ptr<juce::AudioProcessorValueTreeState::ComboBoxAttachment> largAtt, modoAtt;

    juce::ToggleButton ligado { "Ligado" }, aprender { "Aprender (fixos)" }, travar { "Travar filtros" };
    std::unique_ptr<juce::AudioProcessorValueTreeState::ButtonAttachment> ligAtt, aprAtt, travAtt;

    juce::TextButton limparVivo { "Limpar ao vivo" }, limparTudo { "Limpar tudo" };

    juce::String status { "Aguardando..." };
    juce::String counts;
    int lastEvent = 0;
    double lastEventTime = 0;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (SentinelaEditor)
};
