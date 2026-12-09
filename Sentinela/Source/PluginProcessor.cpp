#include "PluginProcessor.h"
#include "PluginEditor.h"

using APVTS = juce::AudioProcessorValueTreeState;

SentinelaProcessor::SentinelaProcessor()
    : AudioProcessor (BusesProperties()
                          .withInput ("Entrada", juce::AudioChannelSet::stereo(), true)
                          .withOutput ("Saida", juce::AudioChannelSet::stereo(), true)),
      apvts (*this, nullptr, "SENTINELA", createLayout())
{
    pLigado   = apvts.getRawParameterValue (ids::ligado);
    pSens     = apvts.getRawParameterValue (ids::sens);
    pProf     = apvts.getRawParameterValue (ids::profMax);
    pLarg     = apvts.getRawParameterValue (ids::largura);
    pFixos    = apvts.getRawParameterValue (ids::fixos);
    pVivo     = apvts.getRawParameterValue (ids::aoVivo);
    pLib      = apvts.getRawParameterValue (ids::liberar);
    pModo     = apvts.getRawParameterValue (ids::modo);
    pAprender = apvts.getRawParameterValue (ids::aprender);
    pTravar   = apvts.getRawParameterValue (ids::travar);
    pDesloc   = apvts.getRawParameterValue (ids::desloc);
    pCorte    = apvts.getRawParameterValue (ids::corteMin);
    pSaida    = apvts.getRawParameterValue (ids::saida);
}

APVTS::ParameterLayout SentinelaProcessor::createLayout()
{
    using namespace juce;
    std::vector<std::unique_ptr<RangedAudioParameter>> p;

    auto pct = AudioParameterFloatAttributes().withStringFromValueFunction ([] (float v, int) { return String (roundToInt (v)) + " %"; });
    auto db  = AudioParameterFloatAttributes().withStringFromValueFunction ([] (float v, int) { return String (v, 1) + " dB"; });
    auto hz  = AudioParameterFloatAttributes().withStringFromValueFunction ([] (float v, int) { return v < 0.05f ? String ("Desligado") : String (v, 1) + " Hz"; });
    auto hz0 = AudioParameterFloatAttributes().withStringFromValueFunction ([] (float v, int) { return String (roundToInt (v)) + " Hz"; });
    auto sec = AudioParameterFloatAttributes().withStringFromValueFunction ([] (float v, int) { return v < 0.5f ? String ("Nunca") : String (roundToInt (v)) + " s"; });

    p.push_back (std::make_unique<AudioParameterBool>  (ParameterID { ids::ligado, 1 }, "Ligado", true));
    p.push_back (std::make_unique<AudioParameterFloat> (ParameterID { ids::sens, 1 }, "Sensibilidade", NormalisableRange<float> (0.f, 100.f, 1.f), 60.f, pct));
    p.push_back (std::make_unique<AudioParameterFloat> (ParameterID { ids::profMax, 1 }, "Profundidade maxima", NormalisableRange<float> (3.f, 30.f, 0.5f), 18.f, db));
    p.push_back (std::make_unique<AudioParameterChoice> (ParameterID { ids::largura, 1 }, "Largura do filtro",
                                                         StringArray { "Ultra estreito (1/40 oit.)", "Estreito (1/20 oit.)", juce::String::fromUTF8 ("Médio (1/10 oit.)"), "Largo (1/5 oit.)" }, 1));
    p.push_back (std::make_unique<AudioParameterInt>   (ParameterID { ids::fixos, 1 }, "Filtros fixos", 0, 16, 16));
    p.push_back (std::make_unique<AudioParameterInt>   (ParameterID { ids::aoVivo, 1 }, "Filtros ao vivo", 0, 24, 16));
    p.push_back (std::make_unique<AudioParameterFloat> (ParameterID { ids::liberar, 1 }, "Soltar filtros ao vivo apos",
                                                        NormalisableRange<float> (0.f, 300.f, 1.f, 0.5f), 30.f, sec));
    p.push_back (std::make_unique<AudioParameterChoice> (ParameterID { ids::modo, 1 }, "Modo", StringArray { "Fala", juce::String::fromUTF8 ("Música"), juce::String::fromUTF8 ("Coral / Ambiência") }, 0));
    p.push_back (std::make_unique<AudioParameterBool>  (ParameterID { ids::aprender, 1 }, "Aprender (fixos)", false));
    p.push_back (std::make_unique<AudioParameterBool>  (ParameterID { ids::travar, 1 }, "Travar filtros", false));
    p.push_back (std::make_unique<AudioParameterFloat> (ParameterID { ids::desloc, 1 }, "Deslocador de frequencia", NormalisableRange<float> (0.f, 12.f, 0.5f), 0.f, hz));
    p.push_back (std::make_unique<AudioParameterFloat> (ParameterID { ids::corteMin, 1 }, "Frequencia minima", NormalisableRange<float> (40.f, 1000.f, 1.f, 0.5f), 80.f, hz0));
    p.push_back (std::make_unique<AudioParameterFloat> (ParameterID { ids::saida, 1 }, "Ganho de saida", NormalisableRange<float> (-24.f, 12.f, 0.1f), 0.f, db));

    return { p.begin(), p.end() };
}

double SentinelaProcessor::widthToQ (int choice)
{
    static const double bw[] = { 1.0 / 40.0, 1.0 / 20.0, 1.0 / 10.0, 1.0 / 5.0 };
    const double b = std::pow (2.0, bw[juce::jlimit (0, 3, choice)]);
    return std::sqrt (b) / (b - 1.0);
}

bool SentinelaProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    const auto out = layouts.getMainOutputChannelSet();
    if (out != juce::AudioChannelSet::mono() && out != juce::AudioChannelSet::stereo()) return false;
    return layouts.getMainInputChannelSet() == out;
}

void SentinelaProcessor::updateSettings()
{
    sentinela::Settings s;
    s.enabled      = pLigado->load() > 0.5f;
    s.sensitivity  = pSens->load() / 100.0f;
    s.maxDepthDb   = pProf->load();
    s.q            = (float) widthToQ ((int) pLarg->load());
    s.maxFixed     = (int) pFixos->load();
    s.maxLive      = (int) pVivo->load();
    s.releaseSec   = pLib->load();
    s.mode         = (int) pModo->load();
    s.learnFixed   = pAprender->load() > 0.5f;
    s.freeze       = pTravar->load() > 0.5f;
    s.shiftHz      = pDesloc->load();
    s.minFreq      = pCorte->load();
    s.maxFreq      = (float) juce::jmin (16000.0, getSampleRate() * 0.45);
    s.outputGainDb = pSaida->load();
    engine.setSettings (s);
}

void SentinelaProcessor::prepareToPlay (double sampleRate, int)
{
    updateSettings();
    engine.prepare (sampleRate, juce::jmax (1, getTotalNumOutputChannels()));
    setLatencySamples (0);
}

void SentinelaProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer&)
{
    juce::ScopedNoDenormals noDenormals;
    for (int c = getTotalNumInputChannels(); c < getTotalNumOutputChannels(); ++c)
        buffer.clear (c, 0, buffer.getNumSamples());

    updateSettings();
    engine.process (buffer.getArrayOfWritePointers(), buffer.getNumChannels(), buffer.getNumSamples());
}

juce::AudioProcessorEditor* SentinelaProcessor::createEditor()
{
    return new SentinelaEditor (*this);
}

//==============================================================================
// Estado: parâmetros + filtros fixos aprendidos (para voltar no próximo show)
void SentinelaProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    auto state = apvts.copyState();
    std::unique_ptr<juce::XmlElement> xml (state.createXml());
    auto* fixed = xml->createNewChildElement ("FILTROS_FIXOS");
    for (auto& n : engine.getFixedNotches())
    {
        auto* e = fixed->createNewChildElement ("F");
        e->setAttribute ("freq", n.freq);
        e->setAttribute ("db", n.depthDb);
        e->setAttribute ("q", n.q);
    }
    copyXmlToBinary (*xml, destData);
}

void SentinelaProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    std::unique_ptr<juce::XmlElement> xml (getXmlFromBinary (data, sizeInBytes));
    if (xml == nullptr) return;

    std::vector<sentinela::FeedbackEngine::SavedNotch> list;
    if (auto* fixed = xml->getChildByName ("FILTROS_FIXOS"))
    {
        for (auto* e : fixed->getChildIterator())
            list.push_back ({ (float) e->getDoubleAttribute ("freq", 1000.0),
                              (float) e->getDoubleAttribute ("db", -6.0),
                              (float) e->getDoubleAttribute ("q", 28.8) });
        xml->removeChildElement (fixed, true);
    }

    if (xml->hasTagName (apvts.state.getType()))
        apvts.replaceState (juce::ValueTree::fromXml (*xml));

    engine.requestRestore (list);
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    return new SentinelaProcessor();
}
