#pragma once

#include <juce_audio_processors/juce_audio_processors.h>
#include "dsp/FeedbackEngine.h"

namespace ids
{
    static const juce::String ligado    { "ligado" };
    static const juce::String sens      { "sens" };
    static const juce::String profMax   { "profMax" };
    static const juce::String largura   { "largura" };
    static const juce::String fixos     { "fixos" };
    static const juce::String aoVivo    { "aoVivo" };
    static const juce::String liberar   { "liberar" };
    static const juce::String modo      { "modo" };
    static const juce::String aprender  { "aprender" };
    static const juce::String travar    { "travar" };
    static const juce::String desloc    { "desloc" };
    static const juce::String corteMin  { "corteMin" };
    static const juce::String saida     { "saida" };
}

class SentinelaProcessor : public juce::AudioProcessor
{
public:
    SentinelaProcessor();
    ~SentinelaProcessor() override = default;

    void prepareToPlay (double sampleRate, int samplesPerBlock) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layouts) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return "Sentinela"; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }

    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}

    void getStateInformation (juce::MemoryBlock& destData) override;
    void setStateInformation (const void* data, int sizeInBytes) override;

    static juce::AudioProcessorValueTreeState::ParameterLayout createLayout();
    static double widthToQ (int choice);

    juce::AudioProcessorValueTreeState apvts;
    sentinela::FeedbackEngine engine;

private:
    void updateSettings();

    std::atomic<float>* pLigado = nullptr;
    std::atomic<float>* pSens = nullptr;
    std::atomic<float>* pProf = nullptr;
    std::atomic<float>* pLarg = nullptr;
    std::atomic<float>* pFixos = nullptr;
    std::atomic<float>* pVivo = nullptr;
    std::atomic<float>* pLib = nullptr;
    std::atomic<float>* pModo = nullptr;
    std::atomic<float>* pAprender = nullptr;
    std::atomic<float>* pTravar = nullptr;
    std::atomic<float>* pDesloc = nullptr;
    std::atomic<float>* pCorte = nullptr;
    std::atomic<float>* pSaida = nullptr;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (SentinelaProcessor)
};
